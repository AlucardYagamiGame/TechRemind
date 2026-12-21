import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createProgressRepository } from './repository.ts';

describe('canSaveProgress', () => {
  it('accepts a public, not retired Question or a private Question of this User', async () => {
    const { db, queries } = createRecordingDb([['question-1']]);

    const found = await createProgressRepository(db).canSaveProgress(
      'user-1',
      'question-1',
    );

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(/"questions"\."id" = \$1 and \(/);
    expect(text).toMatch(
      /"questions"\."visibility" = \$2 and "questions"\."retired_at" is null/,
    );
    expect(text).toMatch(
      /"questions"\."visibility" = \$3 and "questions"\."owner_id" = \$4/,
    );
    expect(params).toEqual(['question-1', 'public', 'private', 'user-1', 1]);
    expect(found).toBe(true);
  });

  it('says no when there is no row, for example a private Question of another account', async () => {
    const { db } = createRecordingDb();

    expect(
      await createProgressRepository(db).canSaveProgress(
        'user-2',
        'question-1',
      ),
    ).toBe(false);
  });
});
