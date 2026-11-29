// Test helpers for the auth endpoints: in-memory repositories, a fake email sender and a ready Express app.
// No database and no network. Not part of the production build (excluded in tsconfig.build.json).
//
// Time: the services use `new Date()`, so tests fake only `Date` (vi.useFakeTimers({ toFake: ['Date'], now }))
// and move the clock with vi.setSystemTime. The rate limiters use the same fake clock.
import { createHash } from 'node:crypto';
import request from 'supertest';
import type { Express } from 'express';
import { createLimiters } from '../auth/limiters.ts';
import { hashPassword } from '../auth/password.ts';
import type { PasswordHasher } from '../auth/service.ts';
import { createAuthRouter } from '../auth/router.ts';
import { createAuthService } from '../auth/service.ts';
import type { AuthRepository, AuthSessionRecord, NewAuthSession, UserRecord } from '../auth/repository.ts';
import type { UpdateExecutor, VerificationRepository, VerificationTokenRecord } from '../auth/verification-repository.ts';
import { createVerificationService } from '../auth/verification-service.ts';
import type { RateLimitValues } from '../config/rate-limits.ts';
import type { EmailMessage, EmailSender } from '../email/send-email.ts';
import { AppError } from '../http/errors.ts';
import { createApp } from '../server.ts';

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

export const appBaseUrl = 'https://app.test';

// Fast fake for Argon2: "hash(password)". `verifyCalls` records which hash was checked (also the dummy one).
export function createFakePasswords() {
  const verifyCalls: string[] = [];
  const passwords: PasswordHasher = {
    hash: (password) => Promise.resolve(`hash(${password})`),
    verify: (hash, password) => {
      verifyCalls.push(hash);
      return Promise.resolve(hash === `hash(${password})`);
    },
  };
  return { passwords, verifyCalls };
}

export const hashOf = (password: string) => `hash(${password})`;

const unlimited = { limit: 10_000, windowMs: 60 * 60 * 1000 };
// Limits that never get in the way; tests of the limits pass `limits: rateLimits` (the real values).
export const relaxedLimits: RateLimitValues = {
  loginFailed: unlimited,
  loginNotVerified: unlimited,
  emailPerEmailCooldown: unlimited,
  emailPerEmailHour: unlimited,
  emailPerIpHour: unlimited,
};

export interface StoredToken extends VerificationTokenRecord {
  // Order of creation, so two links created at the same fake millisecond still have a "latest".
  sequence: number;
}

export interface TestEnvOptions {
  isProduction?: boolean;
  limits?: RateLimitValues;
  dailyLimit?: number;
  // Use real Argon2id instead of the fast fake.
  realPasswords?: boolean;
}

// Lets the limiters correct their counters after a response has been sent.
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

export const ipA = '203.0.113.7';
export const ipB = '203.0.113.8';

export function createTestEnv(options: TestEnvOptions = {}) {
  const isProduction = options.isProduction ?? false;
  const users: UserRecord[] = [];
  const sessions = new Map<string, NewAuthSession>();
  const tokens: StoredToken[] = [];
  const sentEmails: EmailMessage[] = [];
  const emailSending = { fail: false };
  // Lets a test simulate a parallel request that changes the account between two steps of one request.
  const hooks: { beforeCreateUser?: () => void; beforeReplacePassword?: (user: UserRecord) => void } = {};
  let sequence = 0;

  const verificationRepository: VerificationRepository = {
    insertToken(token) {
      tokens.push({ ...token, usedAt: null, isLatest: true, sequence: ++sequence });
      return Promise.resolve();
    },
    deleteToken(id) {
      const index = tokens.findIndex((token) => token.id === id);
      if (index !== -1) tokens.splice(index, 1);
      return Promise.resolve();
    },
    findToken(id) {
      const row = tokens.find((token) => token.id === id);
      if (!row) return Promise.resolve(undefined);
      const isLatest = !tokens.some((other) => other.userId === row.userId && other.sequence > row.sequence);
      return Promise.resolve({ ...row, isLatest });
    },
    // Atomic like the SQL `update ... where used_at is null`: no await between the check and the change.
    claimToken(id, now) {
      const row = tokens.find((token) => token.id === id);
      if (!row || row.usedAt !== null) return Promise.resolve(false);
      row.usedAt = now;
      return Promise.resolve(true);
    },
    countCreatedSince(since) {
      return Promise.resolve(tokens.filter((token) => token.createdAt.getTime() >= since.getTime()).length);
    },
    deleteCreatedBefore(before) {
      for (let index = tokens.length - 1; index >= 0; index -= 1) {
        if ((tokens[index] as StoredToken).createdAt.getTime() < before.getTime()) tokens.splice(index, 1);
      }
      return Promise.resolve();
    },
  };

  const noExecutor = {} as UpdateExecutor;

  const authRepository: AuthRepository = {
    findUserByEmail(email) {
      return Promise.resolve(users.find((user) => user.email === email));
    },
    createUnverifiedUser(input) {
      hooks.beforeCreateUser?.();
      if (users.some((user) => user.email === input.email)) return Promise.resolve(undefined);
      const id = `user-${users.length + 1}`;
      users.push({ id, email: input.email, passwordHash: input.passwordHash, role: 'user', emailVerifiedAt: null });
      return Promise.resolve({ id });
    },
    replacePasswordOfUnverified(userId, passwordHash) {
      const user = users.find((row) => row.id === userId);
      if (user) hooks.beforeReplacePassword?.(user);
      if (!user || user.emailVerifiedAt !== null) return Promise.resolve(false);
      user.passwordHash = passwordHash;
      return Promise.resolve(true);
    },
    insertSession(session) {
      sessions.set(session.id, session);
      return Promise.resolve();
    },
    findSession(id) {
      const session = sessions.get(id);
      const user = session && users.find((row) => row.id === session.userId);
      if (!session || !user) return Promise.resolve(undefined);
      const record: AuthSessionRecord = { ...session, user: { email: user.email, role: user.role } };
      return Promise.resolve(record);
    },
    extendSession(id, expiresAt) {
      const session = sessions.get(id);
      if (session) session.expiresAt = expiresAt;
      return Promise.resolve();
    },
    deleteSession(id) {
      sessions.delete(id);
      return Promise.resolve();
    },
    deleteExpiredSessions(now) {
      for (const [id, session] of sessions) {
        if (session.expiresAt.getTime() < now.getTime()) sessions.delete(id);
      }
      return Promise.resolve();
    },
    // All or nothing: the claim comes first and throws when it lost, then nothing else is changed.
    async verifyEmailAndStartSession(input) {
      await input.claimToken(noExecutor);
      const user = users.find((row) => row.id === input.userId);
      if (!user) throw new AppError('invalid_or_expired_link', 'The link is invalid or has expired');
      user.emailVerifiedAt ??= input.now;
      sessions.set(input.session.id, { ...input.session });
      return { email: user.email, role: user.role };
    },
  };

  const sendEmail: EmailSender = (message) => {
    if (emailSending.fail) return Promise.reject(new AppError('email_send_failed', 'Could not send the email'));
    sentEmails.push(message);
    return Promise.resolve();
  };

  const fake = createFakePasswords();
  const limiters = createLimiters(options.limits ?? relaxedLimits);
  const verification = createVerificationService({
    repository: verificationRepository,
    sendEmail,
    appBaseUrl,
    dailyLimit: options.dailyLimit ?? 250,
  });
  const service = createAuthService({
    repository: authRepository,
    verification,
    ...(options.realPasswords ? {} : { passwords: fake.passwords }),
  });
  const app: Express = createApp({
    isProduction,
    authRouter: createAuthRouter({ service, limiters, isProduction }),
  });

  // Adds an account directly (as the seed or an earlier registration would have).
  async function addUser(input: { email: string; password: string; verified: boolean; role?: 'user' | 'admin' }) {
    const user: UserRecord = {
      id: `user-${users.length + 1}`,
      email: input.email,
      passwordHash: options.realPasswords ? await hashPassword(input.password) : hashOf(input.password),
      role: input.role ?? 'user',
      emailVerifiedAt: input.verified ? new Date() : null,
    };
    users.push(user);
    return user;
  }

  async function post(path: string, body?: unknown, extra: { ip?: string; cookie?: string; headers?: Record<string, string> } = {}) {
    let call = request(app).post(path).set('X-Forwarded-For', extra.ip ?? ipA);
    if (extra.cookie) call = call.set('Cookie', extra.cookie);
    for (const [name, value] of Object.entries(extra.headers ?? {})) call = call.set(name, value);
    const response = await (body === undefined ? call : call.send(body as object));
    await settle();
    return response;
  }

  async function get(path: string, extra: { ip?: string; cookie?: string } = {}) {
    let call = request(app).get(path).set('X-Forwarded-For', extra.ip ?? ipA);
    if (extra.cookie) call = call.set('Cookie', extra.cookie);
    const response = await call;
    await settle();
    return response;
  }

  // The token from the link of the n-th sent email (default: the last one).
  function tokenOfEmail(index = sentEmails.length - 1): string {
    const message = sentEmails[index];
    const match = message?.text.match(/\/verify-email\?token=([A-Za-z0-9_-]+)/);
    if (!match?.[1]) throw new Error(`no verification link in email ${index}`);
    return match[1];
  }

  return {
    app,
    users,
    sessions,
    tokens,
    sentEmails,
    emailSending,
    hooks,
    limiters,
    verifyCalls: fake.verifyCalls,
    addUser,
    post,
    get,
    tokenOfEmail,
    userByEmail: (email: string) => users.find((user) => user.email === email),
  };
}

export type TestEnv = ReturnType<typeof createTestEnv>;

// "name=value" of the cookie that a response sets (for the next request), or undefined.
export function cookieFrom(response: request.Response, name = 'auth'): string | undefined {
  const header = response.headers['set-cookie'] as string[] | string | undefined;
  const lines = Array.isArray(header) ? header : header ? [header] : [];
  return lines.map((line) => line.split(';')[0] as string).find((pair) => pair.startsWith(`${name}=`));
}

// The whole Set-Cookie line (with its attributes) for `name`.
export function setCookieLine(response: request.Response, name = 'auth'): string | undefined {
  const header = response.headers['set-cookie'] as string[] | string | undefined;
  const lines = Array.isArray(header) ? header : header ? [header] : [];
  return lines.find((line) => line.startsWith(`${name}=`));
}

export function tokenOfCookie(pair: string): string {
  return decodeURIComponent(pair.slice(pair.indexOf('=') + 1));
}
