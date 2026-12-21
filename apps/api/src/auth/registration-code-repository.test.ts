import { describe, expect, it } from 'vitest';
import { createRecordingDb } from '../test-support/recording-db.ts';
import { createRegistrationCodeRepository } from './registration-code-repository.ts';

const createdAt = new Date('2026-12-14T10:00:00.000Z');

describe('createRegistrationCodeRepository', () => {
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
});
