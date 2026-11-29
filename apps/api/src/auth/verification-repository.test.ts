// No database here: a fake pg client records the SQL that Drizzle builds, so the shape of the queries
// (latest row, atomic claim, 24-hour count, cleanup) is checked without a connection.
// Behaviour against real PostgreSQL is covered by the integration tests on the Neon test branch (not part of this file).
import { describe, expect, it } from 'vitest';
import { createRecordingDb } from '../test-support/recording-db.ts';
import { createVerificationRepository } from './verification-repository.ts';

const createdAt = new Date('2026-11-29T10:00:00.000Z');
const expiresAt = new Date('2026-11-30T10:00:00.000Z');

describe('createVerificationRepository', () => {
  it('inserts a row with the hash as id and no token column', async () => {
    const { db, queries } = createRecordingDb();
    await createVerificationRepository(db).insertToken({ id: 'hash', userId: 'user-1', createdAt, expiresAt });
    expect(queries).toHaveLength(1);
    expect(queries[0]?.text).toMatch(/^insert into "email_verification_tokens"/);
    expect(queries[0]?.text).not.toContain('token"');
    expect(queries[0]?.params).toContain('hash');
    expect(queries[0]?.params).toContain('user-1');
  });

  it('deletes a row by id', async () => {
    const { db, queries } = createRecordingDb();
    await createVerificationRepository(db).deleteToken('hash');
    expect(queries[0]?.text).toMatch(/^delete from "email_verification_tokens" where "email_verification_tokens"\."id" = \$1/);
    expect(queries[0]?.params).toEqual(['hash']);
  });

  it('reads a row with the is-latest flag: no row of the same user with a later createdAt', async () => {
    const { db, queries } = createRecordingDb([['hash', 'user-1', createdAt, expiresAt, null, true]]);
    const record = await createVerificationRepository(db).findToken('hash');

    expect(record).toEqual({ id: 'hash', userId: 'user-1', createdAt, expiresAt, usedAt: null, isLatest: true });
    const text = queries[0]?.text ?? '';
    expect(text).toContain('not exists');
    expect(text).toContain('"newer_token"');
    expect(text).toMatch(/"newer_token"\."created_at" > "email_verification_tokens"\."created_at"/);
    expect(text).toMatch(/"newer_token"\."user_id" = "email_verification_tokens"\."user_id"/);
    expect(queries[0]?.params).toEqual(['hash']);
  });

  it('gives undefined when the row does not exist', async () => {
    const { db } = createRecordingDb([]);
    expect(await createVerificationRepository(db).findToken('missing')).toBeUndefined();
  });

  it('claims atomically: update ... where id = ? and used_at is null', async () => {
    const { db, queries } = createRecordingDb([['hash']]);
    const claimed = await createVerificationRepository(db).claimToken('hash', createdAt);
    expect(claimed).toBe(true);
    const text = queries[0]?.text ?? '';
    expect(text).toMatch(/^update "email_verification_tokens" set "used_at" = \$1 where/);
    expect(text).toMatch(/"id" = \$2 and "email_verification_tokens"\."used_at" is null/);
    expect(text).toContain('returning');
    expect(queries[0]?.params[1]).toBe('hash');
  });

  it('reports false when no row was updated (used already, or unknown)', async () => {
    const { db } = createRecordingDb([]);
    expect(await createVerificationRepository(db).claimToken('hash', createdAt)).toBe(false);
  });

  it('runs the claim on the given executor (a transaction) instead of the default one', async () => {
    const { db, queries } = createRecordingDb([]);
    const { db: transaction, queries: transactionQueries } = createRecordingDb([['hash']]);
    const claimed = await createVerificationRepository(db).claimToken('hash', createdAt, transaction);
    expect(claimed).toBe(true);
    expect(queries).toHaveLength(0);
    expect(transactionQueries).toHaveLength(1);
  });

  it('counts the rows created since a date', async () => {
    const { db, queries } = createRecordingDb([[249]]);
    const since = new Date('2026-11-28T10:00:00.000Z');
    expect(await createVerificationRepository(db).countCreatedSince(since)).toBe(249);
    expect(queries[0]?.text).toMatch(/select count\(\*\) from "email_verification_tokens" where "email_verification_tokens"\."created_at" >= \$1/);
    expect(queries[0]?.params).toHaveLength(1);
  });

  it('deletes the rows created before a date', async () => {
    const { db, queries } = createRecordingDb();
    await createVerificationRepository(db).deleteCreatedBefore(createdAt);
    expect(queries[0]?.text).toMatch(/^delete from "email_verification_tokens" where "email_verification_tokens"\."created_at" < \$1/);
  });
});
