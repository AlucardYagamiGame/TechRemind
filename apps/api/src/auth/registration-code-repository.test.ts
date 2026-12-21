import { describe, expect, it } from 'vitest';
import { createRecordingDb } from '../test-support/recording-db.ts';
import { createRegistrationCodeRepository } from './registration-code-repository.ts';

const createdAt = new Date('2026-12-14T10:00:00.000Z');
const expiresAt = new Date('2026-12-14T10:15:00.000Z');
const newCode = {
  attemptId: 'attempt-1',
  email: 'user@example.com',
  purpose: 'registration' as const,
  codeHash: 'hash',
  createdAt,
  expiresAt,
};

describe('createRegistrationCodeRepository', () => {
  it('inserts the hash of the code and gives the id of the new row', async () => {
    const { db, queries } = createRecordingDb([['row-1']]);
    const id = await createRegistrationCodeRepository(db).insertCode(newCode);

    expect(id).toBe('row-1');
    expect(queries[0]?.text).toMatch(/^insert into "registration_codes"/);
    expect(queries[0]?.params).toEqual(
      expect.arrayContaining(['attempt-1', 'user@example.com', 'hash']),
    );
  });

  it('fails when the insert returns no row', async () => {
    const { db } = createRecordingDb([]);
    await expect(
      createRegistrationCodeRepository(db).insertCode(newCode),
    ).rejects.toThrow('Inserting a registration code failed');
  });

  it('deletes a row by id', async () => {
    const { db, queries } = createRecordingDb();
    await createRegistrationCodeRepository(db).deleteCode('row-1');

    expect(queries[0]?.text).toMatch(
      /^delete from "registration_codes" where "registration_codes"\."id" = \$1/,
    );
    expect(queries[0]?.params).toEqual(['row-1']);
  });

  it('reads only the latest row of one attempt', async () => {
    const { db, queries } = createRecordingDb([]);
    const record =
      await createRegistrationCodeRepository(db).findLatestCode('attempt-1');

    expect(record).toBeUndefined();
    expect(queries[0]?.text).toMatch(
      /where "registration_codes"\."attempt_id" = \$1 order by "registration_codes"\."created_at" desc limit \$2/,
    );
    expect(queries[0]?.params).toEqual(['attempt-1', 1]);
  });

  it('checks a code and counts a wrong entry in ONE update of an unused row with attempts left', async () => {
    const { db, queries } = createRecordingDb([[true]]);
    const matched = await createRegistrationCodeRepository(db).tryCode({
      id: 'row-1',
      codeHash: 'hash',
      maxFailedAttempts: 5,
    });

    expect(matched).toBe(true);
    expect(queries).toHaveLength(1);
    const text = queries[0]?.text ?? '';
    expect(text).toMatch(
      /^update "registration_codes" set "failed_attempts" = "registration_codes"\."failed_attempts" \+ case when "registration_codes"\."code_hash" = \$1 then 0 else 1 end/,
    );
    expect(text).toMatch(/"used_at" is null/);
    expect(text).toMatch(/"failed_attempts" < \$3/);
    expect(queries[0]?.params).toEqual(['hash', 'row-1', 5, 'hash']);
  });

  it('refuses a wrong code', async () => {
    const { db } = createRecordingDb([[false]]);
    expect(
      await createRegistrationCodeRepository(db).tryCode({
        id: 'row-1',
        codeHash: 'other',
        maxFailedAttempts: 5,
      }),
    ).toBe(false);
  });

  it('refuses when no row can be tried (used, or no attempts left)', async () => {
    const { db } = createRecordingDb([]);
    expect(
      await createRegistrationCodeRepository(db).tryCode({
        id: 'row-1',
        codeHash: 'hash',
        maxFailedAttempts: 5,
      }),
    ).toBe(false);
  });

  it('claims atomically on the given executor: only an unused row', async () => {
    const { db, queries } = createRecordingDb([]);
    const { db: transaction, queries: transactionQueries } = createRecordingDb([
      ['row-1'],
    ]);
    const claimed = await createRegistrationCodeRepository(db).claimCode(
      'row-1',
      createdAt,
      transaction,
    );

    expect(claimed).toBe(true);
    expect(queries).toHaveLength(0);
    expect(transactionQueries[0]?.text).toMatch(
      /^update "registration_codes" set "used_at" = \$1 where .*"used_at" is null/,
    );
  });

  it('reports false when the code was used already', async () => {
    const { db } = createRecordingDb([]);
    expect(
      await createRegistrationCodeRepository(db).claimCode('row-1', createdAt),
    ).toBe(false);
  });

  it('counts the rows created since a date', async () => {
    const { db, queries } = createRecordingDb([[249]]);
    expect(
      await createRegistrationCodeRepository(db).countCreatedSince(createdAt),
    ).toBe(249);
    expect(queries[0]?.text).toMatch(
      /select count\(\*\) from "registration_codes" where "registration_codes"\."created_at" >= \$1/,
    );
  });

  it('deletes the rows created before a date', async () => {
    const { db, queries } = createRecordingDb();
    await createRegistrationCodeRepository(db).deleteCreatedBefore(createdAt);

    expect(queries[0]?.text).toMatch(
      /^delete from "registration_codes" where "registration_codes"\."created_at" < \$1/,
    );
  });
});
