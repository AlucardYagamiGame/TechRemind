import { and, eq, isNull, lt } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { authSessions, users } from '../db/schema.ts';
import { AppError } from '../http/errors.ts';
import type { UpdateExecutor } from './verification-repository.ts';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  role: string;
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
  user: { email: string; role: string };
}

export interface VerifyAndStartSessionInput {
  userId: string;
  now: Date;
  session: NewAuthSession;
  claimToken: (executor: UpdateExecutor) => Promise<void>;
}

export interface CompleteRegistrationInput {
  email: string;
  passwordHash: string;
  now: Date;
  session: Omit<NewAuthSession, 'userId'>;
  claimCode: (executor: UpdateExecutor) => Promise<void>;
}

export interface AuthRepository {
  completeRegistration(
    input: CompleteRegistrationInput,
  ): Promise<{ email: string; role: string }>;
  findUserByEmail(email: string): Promise<UserRecord | undefined>;
  createUnverifiedUser(input: {
    email: string;
    passwordHash: string;
  }): Promise<{ id: string } | undefined>;
  replacePasswordOfUnverified(
    userId: string,
    passwordHash: string,
  ): Promise<boolean>;
  insertSession(session: NewAuthSession): Promise<void>;
  findSession(id: string): Promise<AuthSessionRecord | undefined>;
  extendSession(id: string, expiresAt: Date): Promise<void>;
  deleteSession(id: string): Promise<void>;
  deleteExpiredSessions(now: Date): Promise<void>;
  verifyEmailAndStartSession(
    input: VerifyAndStartSessionInput,
  ): Promise<{ email: string; role: string }>;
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
          emailVerifiedAt: users.emailVerifiedAt,
        })
        .from(users)
        .where(eq(users.email, email));
      return row;
    },

    async createUnverifiedUser(input) {
      const [created] = await db
        .insert(users)
        .values({
          email: input.email,
          passwordHash: input.passwordHash,
          role: 'user',
          emailVerifiedAt: null,
        })
        .onConflictDoNothing({ target: users.email })
        .returning({ id: users.id });
      return created;
    },

    async replacePasswordOfUnverified(userId, passwordHash) {
      const updated = await db
        .update(users)
        .set({ passwordHash })
        .where(and(eq(users.id, userId), isNull(users.emailVerifiedAt)))
        .returning({ id: users.id });
      return updated.length === 1;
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
          .returning({ id: users.id, email: users.email, role: users.role });
        if (!user)
          throw new AppError('email_taken', 'This email is already registered');
        await tx
          .insert(authSessions)
          .values({ ...input.session, userId: user.id });
        return { email: user.email, role: user.role };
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
        })
        .from(authSessions)
        .innerJoin(users, eq(users.id, authSessions.userId))
        .where(eq(authSessions.id, id));
      if (!row) return undefined;
      return {
        id: row.id,
        userId: row.userId,
        expiresAt: row.expiresAt,
        user: { email: row.email, role: row.role },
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

    async verifyEmailAndStartSession(input) {
      return db.transaction(async (tx) => {
        await input.claimToken(tx);
        await tx
          .update(users)
          .set({ emailVerifiedAt: input.now })
          .where(
            and(eq(users.id, input.userId), isNull(users.emailVerifiedAt)),
          );
        const [user] = await tx
          .select({ email: users.email, role: users.role })
          .from(users)
          .where(eq(users.id, input.userId));
        if (!user)
          throw new AppError(
            'invalid_or_expired_link',
            'The link is invalid or has expired',
          );
        await tx.insert(authSessions).values(input.session);
        return user;
      });
    },
  };
}
