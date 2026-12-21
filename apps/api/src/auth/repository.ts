import { and, eq, isNotNull, isNull, lt } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { authSessions, users } from '../db/schema.ts';
import { AppError } from '../http/errors.ts';
import type { UpdateExecutor } from './registration-code-repository.ts';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: string;
  avatarUrl: string | null;
  emailVerifiedAt: Date | null;
}

export interface NewAuthSession {
  id: string;
  userId: string;
  expiresAt: Date;
}

export interface AuthSessionRecord {
  id: string;
  userId: string;
  expiresAt: Date;
  user: { email: string; role: string; avatarUrl: string | null };
}

export interface CompleteRegistrationInput {
  email: string;
  passwordHash: string;
  now: Date;
  session: Omit<NewAuthSession, 'userId'>;
  claimCode: (executor: UpdateExecutor) => Promise<void>;
}

export interface ResetPasswordInput {
  email: string;
  passwordHash: string;
  session: Omit<NewAuthSession, 'userId'>;
  claimCode: (executor: UpdateExecutor) => Promise<void>;
}

export interface AuthRepository {
  completeRegistration(
    input: CompleteRegistrationInput,
  ): Promise<{ email: string; role: string; avatarUrl: string | null }>;
  resetPassword(
    input: ResetPasswordInput,
  ): Promise<{ email: string; role: string; avatarUrl: string | null }>;
  findUserByEmail(email: string): Promise<UserRecord | undefined>;
  insertSession(session: NewAuthSession): Promise<void>;
  findSession(id: string): Promise<AuthSessionRecord | undefined>;
  extendSession(id: string, expiresAt: Date): Promise<void>;
  deleteSession(id: string): Promise<void>;
  deleteExpiredSessions(now: Date): Promise<void>;
  setAvatarUrl(userId: string, avatarUrl: string | null): Promise<void>;
}

export function createAuthRepository(db: Db): AuthRepository {
  return {
    async findUserByEmail(email) {
      const [row] = await db
        .select({
          id: users.id,
          email: users.email,
          passwordHash: users.passwordHash,
          role: users.role,
          avatarUrl: users.avatarUrl,
          emailVerifiedAt: users.emailVerifiedAt,
        })
        .from(users)
        .where(eq(users.email, email));
      return row;
    },

    async completeRegistration(input) {
      return db.transaction(async (tx) => {
        await input.claimCode(tx);
        const verified = {
          passwordHash: input.passwordHash,
          emailVerifiedAt: input.now,
        };
        const [user] = await tx
          .insert(users)
          .values({ email: input.email, role: 'user', ...verified })
          .onConflictDoUpdate({
            target: users.email,
            set: verified,
            setWhere: isNull(users.emailVerifiedAt),
          })
          .returning({
            id: users.id,
            email: users.email,
            role: users.role,
            avatarUrl: users.avatarUrl,
          });
        if (!user)
          throw new AppError('email_taken', 'This email is already registered');
        await tx
          .insert(authSessions)
          .values({ ...input.session, userId: user.id });
        return {
          email: user.email,
          role: user.role,
          avatarUrl: user.avatarUrl,
        };
      });
    },

    async resetPassword(input) {
      return db.transaction(async (tx) => {
        await input.claimCode(tx);
        const [user] = await tx
          .update(users)
          .set({ passwordHash: input.passwordHash })
          .where(
            and(eq(users.email, input.email), isNotNull(users.emailVerifiedAt)),
          )
          .returning({
            id: users.id,
            email: users.email,
            role: users.role,
            avatarUrl: users.avatarUrl,
          });
        if (!user)
          throw new AppError(
            'invalid_or_expired_code',
            'The code is invalid or has expired',
          );
        await tx.delete(authSessions).where(eq(authSessions.userId, user.id));
        await tx
          .insert(authSessions)
          .values({ ...input.session, userId: user.id });
        return {
          email: user.email,
          role: user.role,
          avatarUrl: user.avatarUrl,
        };
      });
    },

    async insertSession(session) {
      await db.insert(authSessions).values(session);
    },

    async findSession(id) {
      const [row] = await db
        .select({
          id: authSessions.id,
          userId: authSessions.userId,
          expiresAt: authSessions.expiresAt,
          email: users.email,
          role: users.role,
          avatarUrl: users.avatarUrl,
        })
        .from(authSessions)
        .innerJoin(users, eq(users.id, authSessions.userId))
        .where(eq(authSessions.id, id));
      if (!row) return undefined;
      return {
        id: row.id,
        userId: row.userId,
        expiresAt: row.expiresAt,
        user: {
          email: row.email,
          role: row.role,
          avatarUrl: row.avatarUrl,
        },
      };
    },

    async extendSession(id, expiresAt) {
      await db
        .update(authSessions)
        .set({ expiresAt })
        .where(eq(authSessions.id, id));
    },

    async deleteSession(id) {
      await db.delete(authSessions).where(eq(authSessions.id, id));
    },

    async deleteExpiredSessions(now) {
      await db.delete(authSessions).where(lt(authSessions.expiresAt, now));
    },

    async setAvatarUrl(userId, avatarUrl) {
      await db.update(users).set({ avatarUrl }).where(eq(users.id, userId));
    },
  };
}
