import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createProgressRepository } from './repository.ts';

const statusUpdatedAt = new Date('2026-12-02T12:00:00.000Z');

describe('hasPublicQuestion', () => {
  it('looks for a public, not retired Question by id', async () => {
    const { db, queries } = createRecordingDb([['question-1']]);

    const found =
      await createProgressRepository(db).hasPublicQuestion('question-1');

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /"questions"\."id" = \$1 and "questions"\."visibility" = \$2 and "questions"\."retired_at" is null/,
    );
    expect(params).toEqual(['question-1', 'public', 1]);
    expect(found).toBe(true);
  });

  it('says no when there is no row', async () => {
    const { db } = createRecordingDb();

    expect(
      await createProgressRepository(db).hasPublicQuestion('question-1'),
    ).toBe(false);
  });
});

describe('saveStatus', () => {
  it('inserts the status and replaces it on the same User and Question', async () => {
    const { db, queries } = createRecordingDb();

    await createProgressRepository(db).saveStatus({
      userId: 'user-1',
      questionId: 'question-1',
      status: 'for_review',
      statusUpdatedAt,
    });

    expect(queries).toHaveLength(1);
    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(/insert into "question_progress"/);
    expect(text).toMatch(
      /on conflict \("user_id","question_id"\) do update set "status" = \$5, "status_updated_at" = \$6/,
    );
    expect(params).toEqual([
      'user-1',
      'question-1',
      'for_review',
      '2026-12-02T12:00:00.000Z',
      'for_review',
      '2026-12-02T12:00:00.000Z',
    ]);
  });
});
