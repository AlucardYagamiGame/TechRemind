import { and, count, desc, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { registrationCodes } from '../db/schema.ts';

export type UpdateExecutor = Pick<Db, 'update'>;

export type CodePurpose = 'registration' | 'reset';

export interface NewRegistrationCode {
  attemptId: string;
  email: string;
  purpose: CodePurpose;
  codeHash: string;
  createdAt: Date;
  expiresAt: Date;
}

export interface RegistrationCodeRecord extends NewRegistrationCode {
  id: string;
  usedAt: Date | null;
  failedAttempts: number;
}

export interface TryCodeInput {
  id: string;
  codeHash: string;
  maxFailedAttempts: number;
}

export type ClaimExecutor = Pick<Db, 'update'>;

export interface RegistrationCodeRepository {
  insertCode(code: NewRegistrationCode): Promise<string>;
  deleteCode(id: string): Promise<void>;
  findLatestCode(
    attemptId: string,
  ): Promise<RegistrationCodeRecord | undefined>;
  tryCode(input: TryCodeInput): Promise<boolean>;
  claimCode(id: string, now: Date, executor?: ClaimExecutor): Promise<boolean>;
  countCreatedSince(since: Date): Promise<number>;
  deleteCreatedBefore(before: Date): Promise<void>;
}

export function createRegistrationCodeRepository(
  db: Db,
): RegistrationCodeRepository {
  const table = registrationCodes;

  return {
    async insertCode(code) {
      const [created] = await db
        .insert(table)
        .values(code)
        .returning({ id: table.id });
      if (!created) throw new Error('Inserting a registration code failed');
      return created.id;
    },

    async deleteCode(id) {
      await db.delete(table).where(eq(table.id, id));
    },

    async findLatestCode(attemptId) {
      const [row] = await db
        .select()
        .from(table)
        .where(eq(table.attemptId, attemptId))
        .orderBy(desc(table.createdAt))
        .limit(1);
      return row;
    },

    async tryCode({ id, codeHash, maxFailedAttempts }) {
      const [row] = await db
        .update(table)
        .set({
          failedAttempts: sql`${table.failedAttempts} + case when ${table.codeHash} = ${codeHash} then 0 else 1 end`,
        })
        .where(
          and(
            eq(table.id, id),
            isNull(table.usedAt),
            lt(table.failedAttempts, maxFailedAttempts),
          ),
        )
        .returning({ matched: sql<boolean>`${table.codeHash} = ${codeHash}` });
      return row?.matched ?? false;
    },

    async claimCode(id, now, executor = db) {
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
