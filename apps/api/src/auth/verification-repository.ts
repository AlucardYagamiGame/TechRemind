import { alias } from 'drizzle-orm/pg-core';
import {
  and,
  count,
  eq,
  gt,
  gte,
  isNull,
  lt,
  notExists,
  sql,
} from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { emailVerificationTokens } from '../db/schema.ts';

export interface NewVerificationToken {
  id: string;
  userId: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface VerificationTokenRecord extends NewVerificationToken {
  usedAt: Date | null;
  isLatest: boolean;
}

export type UpdateExecutor = Pick<Db, 'update'>;

export interface VerificationRepository {
  insertToken(token: NewVerificationToken): Promise<void>;
  deleteToken(id: string): Promise<void>;
  findToken(id: string): Promise<VerificationTokenRecord | undefined>;
  claimToken(
    id: string,
    now: Date,
    executor?: UpdateExecutor,
  ): Promise<boolean>;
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
              .where(
                and(
                  eq(newer.userId, table.userId),
                  gt(newer.createdAt, table.createdAt),
                ),
              ),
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
      const [row] = await db
        .select({ value: count() })
        .from(table)
        .where(gte(table.createdAt, since));
      return row?.value ?? 0;
    },

    async deleteCreatedBefore(before) {
      await db.delete(table).where(lt(table.createdAt, before));
    },
  };
}
