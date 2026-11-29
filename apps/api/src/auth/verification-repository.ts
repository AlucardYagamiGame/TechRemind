// The only place with SQL for Verification links (table `email_verification_tokens`). No business rules here:
// the rules (expiry, latest, daily cap, retention) live in domain/ and in the service.
import { alias } from 'drizzle-orm/pg-core';
import { and, count, eq, gt, gte, isNull, lt, notExists, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { emailVerificationTokens } from '../db/schema.ts';

export interface NewVerificationToken {
  // SHA-256 hex hash of the token. The token itself is never stored.
  id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface VerificationTokenRecord extends NewVerificationToken {
  usedAt: Date | null;
  // true when the User has no row with a later `createdAt` (a new email makes older links invalid).
  isLatest: boolean;
}

// Both `db` and a transaction (`db.transaction(async (tx) => ...)`) fit here, so the claim can run in the
// same transaction as marking the account verified and creating the login session.
export type UpdateExecutor = Pick<Db, 'update'>;

export interface VerificationRepository {
  insertToken(token: NewVerificationToken): Promise<void>;
  deleteToken(id: string): Promise<void>;
  findToken(id: string): Promise<VerificationTokenRecord | undefined>;
  // Atomic: `update ... set used_at = now where id = ? and used_at is null`. true = this call used the token,
  // false = it does not exist or somebody else used it first.
  claimToken(id: string, now: Date, executor?: UpdateExecutor): Promise<boolean>;
  // Rows with createdAt >= since (every row is an email that was sent: failed sends are deleted).
  countCreatedSince(since: Date): Promise<number>;
  deleteCreatedBefore(before: Date): Promise<void>;
}

export function createVerificationRepository(db: Db): VerificationRepository {
  const table = emailVerificationTokens;

  return {
    async insertToken(token) {
      await db.insert(table).values(token);
    },

    async deleteToken(id) {
      await db.delete(table).where(eq(table.id, id));
    },

    async findToken(id) {
      const newer = alias(table, 'newer_token');
      const [row] = await db
        .select({
          id: table.id,
          userId: table.userId,
          createdAt: table.createdAt,
          expiresAt: table.expiresAt,
          usedAt: table.usedAt,
          isLatest: sql<boolean>`${notExists(
            db
              .select({ one: sql`1` })
              .from(newer)
              .where(and(eq(newer.userId, table.userId), gt(newer.createdAt, table.createdAt))),
          )}`,
        })
        .from(table)
        .where(eq(table.id, id));
      return row;
    },

    async claimToken(id, now, executor = db) {
      const claimed = await executor
        .update(table)
        .set({ usedAt: now })
        .where(and(eq(table.id, id), isNull(table.usedAt)))
        .returning({ id: table.id });
      return claimed.length === 1;
    },

    async countCreatedSince(since) {
      const [row] = await db.select({ value: count() }).from(table).where(gte(table.createdAt, since));
      return row?.value ?? 0;
    },

    async deleteCreatedBefore(before) {
      await db.delete(table).where(lt(table.createdAt, before));
    },
  };
}
