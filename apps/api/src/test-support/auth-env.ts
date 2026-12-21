import { createHash } from 'node:crypto';
import request from 'supertest';
import type { Express } from 'express';
import { createLimiters } from '../auth/limiters.ts';
import { hashPassword } from '../auth/password.ts';
import type { PasswordHasher } from '../auth/service.ts';
import type {
  RegistrationCodeRecord,
  RegistrationCodeRepository,
  UpdateExecutor,
} from '../auth/registration-code-repository.ts';
import { createRegistrationService } from '../auth/registration-service.ts';
import { createAvatarRouter } from '../auth/avatar-router.ts';
import { createAvatarService } from '../auth/avatar-service.ts';
import { createCloudinary, signCloudinaryParams } from '../auth/cloudinary.ts';
import { createAuthRouter } from '../auth/router.ts';
import { createAuthService } from '../auth/service.ts';
import type { HumanVerifier } from '../auth/turnstile.ts';
import type {
  AuthRepository,
  AuthSessionRecord,
  NewAuthSession,
  UserRecord,
} from '../auth/repository.ts';
import type { RateLimitValues } from '../config/rate-limits.ts';
import type { EmailMessage, EmailSender } from '../email/send-email.ts';
import { AppError } from '../http/errors.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createApp } from '../server.ts';

export const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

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
export const relaxedLimits: RateLimitValues = {
  loginFailed: unlimited,
  emailPerEmailCooldown: unlimited,
  emailPerEmailHour: unlimited,
};

export interface TestEnvOptions {
  isProduction?: boolean;
  limits?: RateLimitValues;
  dailyLimit?: number;
  realPasswords?: boolean;
  cloudinary?: boolean;
}

const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

export const cloudinaryTestConfig = {
  cloudName: 'demo-cloud',
  apiKey: '123456',
  apiSecret: 'test-api-secret',
  uploadPreset: 'avatars',
};

export const signCloudinaryParamsForTest = (
  params: Record<string, string | number>,
) => signCloudinaryParams(params, cloudinaryTestConfig.apiSecret);

export const testNow = new Date('2026-12-16T10:00:00Z');

export const ipA = '203.0.113.7';
export const ipB = '203.0.113.8';

export function createTestEnv(options: TestEnvOptions = {}) {
  const isProduction = options.isProduction ?? false;
  const users: UserRecord[] = [];
  const sessions = new Map<string, NewAuthSession>();
  const codes: RegistrationCodeRecord[] = [];
  const sentEmails: EmailMessage[] = [];
  const emailSending = { fail: false };
  let sequence = 0;

  const codeRepository: RegistrationCodeRepository = {
    insertCode(code) {
      const id = `code-${++sequence}`;
      codes.push({ ...code, id, usedAt: null, failedAttempts: 0 });
      return Promise.resolve(id);
    },
    deleteCode(id) {
      const index = codes.findIndex((code) => code.id === id);
      if (index !== -1) codes.splice(index, 1);
      return Promise.resolve();
    },
    findLatestCode(attemptId) {
      return Promise.resolve(
        codes.findLast((code) => code.attemptId === attemptId),
      );
    },
    tryCode({ id, codeHash, maxFailedAttempts }) {
      const code = codes.find((row) => row.id === id);
      if (!code || code.usedAt || code.failedAttempts >= maxFailedAttempts)
        return Promise.resolve(false);
      const matched = code.codeHash === codeHash;
      if (!matched) code.failedAttempts += 1;
      return Promise.resolve(matched);
    },
    claimCode(id, now) {
      const code = codes.find((row) => row.id === id);
      if (!code || code.usedAt) return Promise.resolve(false);
      code.usedAt = now;
      return Promise.resolve(true);
    },
    countCreatedSince(since) {
      return Promise.resolve(
        codes.filter((code) => code.createdAt.getTime() >= since.getTime())
          .length,
      );
    },
    deleteCreatedBefore(before) {
      for (let index = codes.length - 1; index >= 0; index -= 1) {
        if (
          (codes[index] as RegistrationCodeRecord).createdAt.getTime() <
          before.getTime()
        )
          codes.splice(index, 1);
      }
      return Promise.resolve();
    },
  };

  const noExecutor = {} as UpdateExecutor;

  const authRepository: AuthRepository = {
    async completeRegistration(input) {
      let user = users.find((row) => row.email === input.email);
      if (user?.emailVerifiedAt)
        throw new AppError('email_taken', 'This email is already registered');
      await input.claimCode(noExecutor);
      if (!user) {
        user = {
          id: `user-${users.length + 1}`,
          email: input.email,
          passwordHash: input.passwordHash,
          role: 'user',
          avatarUrl: null,
          emailVerifiedAt: input.now,
        };
        users.push(user);
      }
      user.passwordHash = input.passwordHash;
      user.emailVerifiedAt = input.now;
      sessions.set(input.session.id, { ...input.session, userId: user.id });
      return {
        email: user.email,
        role: user.role,
        avatarUrl: user.avatarUrl,
      };
    },
    async resetPassword(input) {
      const user = users.find(
        (row) => row.email === input.email && row.emailVerifiedAt,
      );
      await input.claimCode(noExecutor);
      if (!user)
        throw new AppError(
          'invalid_or_expired_code',
          'The code is invalid or has expired',
        );
      user.passwordHash = input.passwordHash;
      for (const [id, session] of sessions) {
        if (session.userId === user.id) sessions.delete(id);
      }
      sessions.set(input.session.id, { ...input.session, userId: user.id });
      return {
        email: user.email,
        role: user.role,
        avatarUrl: user.avatarUrl,
      };
    },
    findUserByEmail(email) {
      return Promise.resolve(users.find((user) => user.email === email));
    },
    insertSession(session) {
      sessions.set(session.id, session);
      return Promise.resolve();
    },
    findSession(id) {
      const session = sessions.get(id);
      const user = session && users.find((row) => row.id === session.userId);
      if (!session || !user) return Promise.resolve(undefined);
      const record: AuthSessionRecord = {
        ...session,
        user: {
          email: user.email,
          role: user.role,
          avatarUrl: user.avatarUrl,
        },
      };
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
    setAvatarUrl(userId, avatarUrl) {
      const user = users.find((row) => row.id === userId);
      if (user) user.avatarUrl = avatarUrl;
      return Promise.resolve();
    },
    deleteExpiredSessions(now) {
      for (const [id, session] of sessions) {
        if (session.expiresAt.getTime() < now.getTime()) sessions.delete(id);
      }
      return Promise.resolve();
    },
  };

  const sendEmail: EmailSender = (message) => {
    if (emailSending.fail)
      return Promise.reject(
        new AppError('email_send_failed', 'Could not send the email'),
      );
    sentEmails.push(message);
    return Promise.resolve();
  };

  const humanCheck: { result: 'accept' | 'reject' | 'unavailable' } = {
    result: 'accept',
  };
  const humanChecks: { token: string | undefined; ip: string | undefined }[] =
    [];
  const verifyHuman: HumanVerifier = (token, ip) => {
    humanChecks.push({ token, ip });
    if (humanCheck.result === 'reject')
      return Promise.reject(
        new AppError('captcha_failed', 'The human check failed'),
      );
    if (humanCheck.result === 'unavailable')
      return Promise.reject(
        new AppError('captcha_unavailable', 'The human check is not available'),
      );
    return Promise.resolve();
  };

  const fake = createFakePasswords();
  const limiters = createLimiters(options.limits ?? relaxedLimits);
  const service = createAuthService({
    repository: authRepository,
    ...(options.realPasswords ? {} : { passwords: fake.passwords }),
  });
  const registration = createRegistrationService({
    repository: codeRepository,
    users: authRepository,
    sendEmail,
    ...(options.realPasswords ? {} : { passwords: fake.passwords }),
    dailyLimit: options.dailyLimit ?? 250,
    codeSecret: 'test-code-secret',
  });
  const cloudinaryRequests: { url: string; body: URLSearchParams }[] = [];
  const cloudinaryAnswer: { status: number; body: unknown } = {
    status: 200,
    body: { result: 'ok' },
  };
  const cloudinaryFetch: typeof fetch = (input, init) => {
    cloudinaryRequests.push({
      url: String(input),
      body: init?.body as URLSearchParams,
    });
    return Promise.resolve(
      new Response(JSON.stringify(cloudinaryAnswer.body), {
        status: cloudinaryAnswer.status,
      }),
    );
  };
  const avatarRouter = createAvatarRouter({
    service: createAvatarService({
      repository: authRepository,
      cloudinary:
        options.cloudinary === false
          ? undefined
          : createCloudinary({
              config: cloudinaryTestConfig,
              now: () => testNow,
              fetchFn: cloudinaryFetch,
            }),
    }),
    optionalUser: createOptionalUser({ service, isProduction }),
    limiter: (_request, _response, next) => next(),
  });
  const app: Express = createApp({
    isProduction,
    avatarRouter,
    authRouter: createAuthRouter({
      service,
      registration,
      limiters,
      verifyHuman,
      isProduction,
    }),
  });

  async function addUser(input: {
    email: string;
    password: string;
    verified: boolean;
    role?: 'user' | 'admin';
  }) {
    const user: UserRecord = {
      id: `user-${users.length + 1}`,
      email: input.email,
      passwordHash: options.realPasswords
        ? await hashPassword(input.password)
        : hashOf(input.password),
      role: input.role ?? 'user',
      avatarUrl: null,
      emailVerifiedAt: input.verified ? new Date() : null,
    };
    users.push(user);
    return user;
  }

  async function post(
    path: string,
    body?: unknown,
    extra: {
      ip?: string;
      cookie?: string;
      headers?: Record<string, string>;
    } = {},
  ) {
    let call = request(app)
      .post(path)
      .set('X-Forwarded-For', extra.ip ?? ipA);
    if (extra.cookie) call = call.set('Cookie', extra.cookie);
    for (const [name, value] of Object.entries(extra.headers ?? {}))
      call = call.set(name, value);
    const response = await (body === undefined
      ? call
      : call.send(body as object));
    await settle();
    return response;
  }

  async function send(
    method: 'put' | 'delete',
    path: string,
    body?: unknown,
    extra: { ip?: string; cookie?: string } = {},
  ) {
    const target = request(app)[method](path);
    let call = target.set('X-Forwarded-For', extra.ip ?? ipA);
    if (extra.cookie) call = call.set('Cookie', extra.cookie);
    const response = await (body === undefined
      ? call
      : call.send(body as object));
    await settle();
    return response;
  }

  async function get(
    path: string,
    extra: { ip?: string; cookie?: string } = {},
  ) {
    let call = request(app)
      .get(path)
      .set('X-Forwarded-For', extra.ip ?? ipA);
    if (extra.cookie) call = call.set('Cookie', extra.cookie);
    const response = await call;
    await settle();
    return response;
  }

  function codeOfEmail(index = sentEmails.length - 1): string {
    const match = sentEmails[index]?.text.match(/^\d{6}$/m);
    if (!match) throw new Error(`no verification code in email ${index}`);
    return match[0];
  }

  return {
    app,
    codes,
    codeOfEmail,
    users,
    sessions,
    sentEmails,
    emailSending,
    humanCheck,
    humanChecks,
    limiters,
    verifyCalls: fake.verifyCalls,
    addUser,
    post,
    get,
    put: (
      path: string,
      body?: unknown,
      extra?: { ip?: string; cookie?: string },
    ) => send('put', path, body, extra),
    del: (path: string, extra?: { ip?: string; cookie?: string }) =>
      send('delete', path, undefined, extra),
    cloudinaryRequests,
    cloudinaryAnswer,
    userByEmail: (email: string) => users.find((user) => user.email === email),
  };
}

export type TestEnv = ReturnType<typeof createTestEnv>;

export function cookieFrom(
  response: request.Response,
  name = 'auth',
): string | undefined {
  const header = response.headers['set-cookie'] as
    string[] | string | undefined;
  const lines = Array.isArray(header) ? header : header ? [header] : [];
  return lines
    .map((line) => line.split(';')[0] as string)
    .find((pair) => pair.startsWith(`${name}=`));
}

export function setCookieLine(
  response: request.Response,
  name = 'auth',
): string | undefined {
  const header = response.headers['set-cookie'] as
    string[] | string | undefined;
  const lines = Array.isArray(header) ? header : header ? [header] : [];
  return lines.find((line) => line.startsWith(`${name}=`));
}

export function tokenOfCookie(pair: string): string {
  return decodeURIComponent(pair.slice(pair.indexOf('=') + 1));
}
