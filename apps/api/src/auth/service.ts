// Use cases of accounts and login sessions, without HTTP: register, resend, verify, login, logout, session lookup.
// The router (auth/router.ts) calls these functions; the repositories are the only code with SQL.
import { isSessionExpired, sessionExpiresAt, shouldExtendSession } from '../domain/auth-session.ts';
import { normalizeEmail } from '../domain/email.ts';
import type { Language } from '../email/templates.ts';
import { AppError } from '../http/errors.ts';
import { hashPassword, verifyPassword } from './password.ts';
import type { AuthRepository } from './repository.ts';
import { generateToken, hashToken } from './token.ts';
import type { VerificationService } from './verification-service.ts';

// What the API shows about the logged-in User (never the password hash).
export interface PublicUser {
  email: string;
  role: 'user' | 'admin';
}

export interface PasswordHasher {
  hash: (password: string) => Promise<string>;
  verify: (hash: string, password: string) => Promise<boolean>;
}

export interface AuthServiceOptions {
  repository: AuthRepository;
  verification: VerificationService;
  // Parameters so tests are deterministic and fast.
  passwords?: PasswordHasher;
  now?: () => Date;
  newToken?: () => string;
}

export type AuthService = ReturnType<typeof createAuthService>;

function toPublicUser(user: { email: string; role: string }): PublicUser {
  return { email: user.email, role: user.role === 'admin' ? 'admin' : 'user' };
}

export function createAuthService(options: AuthServiceOptions) {
  const { repository, verification } = options;
  const passwords = options.passwords ?? { hash: hashPassword, verify: verifyPassword };
  const now = options.now ?? (() => new Date());
  const newToken = options.newToken ?? generateToken;

  // Used for an unknown email, so the answer takes as long as for a known one (no way to list the emails by timing).
  // Started right away, so even the first login attempt does not pay for it.
  const dummyHash = passwords.hash('dummy password for emails that do not exist');
  dummyHash.catch(() => undefined);

  const emailTaken = () => new AppError('email_taken', 'This email is already registered');

  // Register: no cookie and no login. The cap is checked FIRST, before any account lookup, so the answer
  // is the same for every address and nothing is changed when it is reached.
  async function register(input: { email: string; password: string; language: Language }): Promise<void> {
    await verification.assertDailyLimitNotReached();

    const existing = await repository.findUserByEmail(input.email);
    if (existing?.emailVerifiedAt) throw emailTaken();

    const passwordHash = await passwords.hash(input.password);
    let userId: string;
    if (existing) {
      // An Unverified account: the new password replaces the old one (the one who registered first is not trusted).
      if (!(await repository.replacePasswordOfUnverified(existing.id, passwordHash))) throw emailTaken();
      userId = existing.id;
    } else {
      const created = await repository.createUnverifiedUser({ email: input.email, passwordHash });
      if (created) {
        userId = created.id;
      } else {
        // A parallel request created the same email just now: treat it as the "existing" case.
        const raced = await repository.findUserByEmail(input.email);
        if (!raced || raced.emailVerifiedAt) throw emailTaken();
        if (!(await repository.replacePasswordOfUnverified(raced.id, passwordHash))) throw emailTaken();
        userId = raced.id;
      }
    }

    await verification.sendVerificationEmail({ userId, email: input.email, language: input.language });
  }

  // Resend: an unknown or a verified email changes nothing and sends nothing (the router answers the same).
  async function resendVerification(input: { email: string; language: Language }): Promise<void> {
    await verification.assertDailyLimitNotReached();

    const user = await repository.findUserByEmail(input.email);
    if (!user || user.emailVerifiedAt) return;
    await verification.sendVerificationEmail({ userId: user.id, email: user.email, language: input.language });
  }

  async function startSession(userId: string): Promise<string> {
    const token = newToken();
    await repository.insertSession({ id: hashToken(token), userId, expiresAt: sessionExpiresAt(now()) });
    return token;
  }

  // Verify the email: the link must be valid; then, in ONE transaction, it is used up, the account becomes
  // verified and a login session is created. Any invalid link: 400 invalid_or_expired_link, nothing changed.
  async function verifyEmail(token: string): Promise<{ user: PublicUser; sessionToken: string }> {
    const valid = await verification.findValidToken(token);

    const sessionToken = newToken();
    const user = await repository.verifyEmailAndStartSession({
      userId: valid.userId,
      now: now(),
      session: { id: hashToken(sessionToken), userId: valid.userId, expiresAt: sessionExpiresAt(now()) },
      claimToken: (executor) => verification.claimToken(valid.tokenId, executor),
    });
    return { user: toPublicUser(user), sessionToken };
  }

  // Login: the password is checked BEFORE the verified check, so only the right password reveals
  // that an account exists and is unverified. The router marks both errors as failed attempts for the limiters.
  async function login(input: { email: string; password: string }): Promise<{ user: PublicUser; sessionToken: string }> {
    const user = await repository.findUserByEmail(normalizeEmail(input.email));
    const passwordOk = await passwords.verify(user ? user.passwordHash : await dummyHash, input.password);
    if (!user || !passwordOk) throw new AppError('invalid_credentials', 'Invalid email or password');
    if (!user.emailVerifiedAt) throw new AppError('email_not_verified', 'Email is not verified');

    return { user: toPublicUser(user), sessionToken: await startSession(user.id) };
  }

  async function logout(sessionToken: string): Promise<void> {
    await repository.deleteSession(hashToken(sessionToken));
  }

  // The User of a login cookie, or undefined (Guest): unknown or expired session (an expired row is deleted).
  // `extended` = the expiry was moved (at most once per day): the router sends the cookie again with a new lifetime.
  async function findSessionUser(sessionToken: string): Promise<{ user: PublicUser; extended: boolean } | undefined> {
    const session = await repository.findSession(hashToken(sessionToken));
    if (!session) return undefined;

    const current = now();
    if (isSessionExpired(session.expiresAt, current)) {
      await repository.deleteSession(session.id);
      return undefined;
    }
    const extended = shouldExtendSession(session.expiresAt, current);
    if (extended) await repository.extendSession(session.id, sessionExpiresAt(current));
    return { user: toPublicUser(session.user), extended };
  }

  // Housekeeping on server start: expired login sessions are not used again, so they are deleted.
  async function cleanupExpiredSessions(): Promise<void> {
    await repository.deleteExpiredSessions(now());
  }

  return { register, resendVerification, verifyEmail, login, logout, findSessionUser, cleanupExpiredSessions };
}
