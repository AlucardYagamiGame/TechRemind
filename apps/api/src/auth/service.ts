import {
  isSessionExpired,
  sessionExpiresAt,
  shouldExtendSession,
} from '../domain/auth-session.ts';
import { normalizeEmail } from '../domain/email.ts';
import { AppError } from '../http/errors.ts';
import { hashPassword, verifyPassword } from './password.ts';
import type { AuthRepository } from './repository.ts';
import { generateToken, hashToken } from './token.ts';

export interface PublicUser {
  email: string;
  role: 'user' | 'admin';
  avatarUrl: string | null;
}

export interface PasswordHasher {
  hash: (password: string) => Promise<string>;
  verify: (hash: string, password: string) => Promise<boolean>;
}

export interface AuthServiceOptions {
  repository: AuthRepository;
  passwords?: PasswordHasher;
  now?: () => Date;
  newToken?: () => string;
}

export type AuthService = ReturnType<typeof createAuthService>;

function toPublicUser(user: {
  email: string;
  role: string;
  avatarUrl: string | null;
}): PublicUser {
  return {
    email: user.email,
    role: user.role === 'admin' ? 'admin' : 'user',
    avatarUrl: user.avatarUrl,
  };
}

export function createAuthService(options: AuthServiceOptions) {
  const { repository } = options;
  const passwords = options.passwords ?? {
    hash: hashPassword,
    verify: verifyPassword,
  };
  const now = options.now ?? (() => new Date());
  const newToken = options.newToken ?? generateToken;

  const dummyHash = passwords.hash(
    'dummy password for emails that do not exist',
  );
  dummyHash.catch(() => undefined);

  async function startSession(userId: string): Promise<string> {
    const token = newToken();
    await repository.insertSession({
      id: hashToken(token),
      userId,
      expiresAt: sessionExpiresAt(now()),
    });
    return token;
  }

  async function login(input: {
    email: string;
    password: string;
  }): Promise<{ user: PublicUser; sessionToken: string }> {
    const user = await repository.findUserByEmail(normalizeEmail(input.email));
    const passwordOk = await passwords.verify(
      user ? user.passwordHash : await dummyHash,
      input.password,
    );
    if (!user || !passwordOk || !user.emailVerifiedAt)
      throw new AppError('invalid_credentials', 'Invalid email or password');

    return {
      user: toPublicUser(user),
      sessionToken: await startSession(user.id),
    };
  }

  async function logout(sessionToken: string): Promise<void> {
    await repository.deleteSession(hashToken(sessionToken));
  }

  async function findSessionUser(
    sessionToken: string,
  ): Promise<
    { user: PublicUser; userId: string; extended: boolean } | undefined
  > {
    const session = await repository.findSession(hashToken(sessionToken));
    if (!session) return undefined;

    const current = now();
    if (isSessionExpired(session.expiresAt, current)) {
      await repository.deleteSession(session.id);
      return undefined;
    }
    const extended = shouldExtendSession(session.expiresAt, current);
    if (extended)
      await repository.extendSession(session.id, sessionExpiresAt(current));
    return {
      user: toPublicUser(session.user),
      userId: session.userId,
      extended,
    };
  }

  async function cleanupExpiredSessions(): Promise<void> {
    await repository.deleteExpiredSessions(now());
  }

  return {
    login,
    logout,
    findSessionUser,
    cleanupExpiredSessions,
  };
}
