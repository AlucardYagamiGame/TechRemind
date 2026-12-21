import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createProgressRepository } from './repository.ts';

const statusUpdatedAt = new Date('2026-12-02T12:00:00.000Z');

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

describe('saveStatus', () => {
  it('inserts the status and replaces it on the same User and Question', async () => {
    const { db, queries } = createRecordingDb();

    await createProgressRepository(db).saveStatus({
      userId: 'user-1',
      questionId: 'question-1',
      status: 'for_review',
      statusUpdatedAt,
    });

    expect(queries).toHaveLength(2);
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

  it('adds one to the answer count of that day', async () => {
    const { db, queries } = createRecordingDb();

    await createProgressRepository(db).saveStatus({
      userId: 'user-1',
      questionId: 'question-1',
      status: 'known',
      statusUpdatedAt,
    });

    const { text, params } = queries[1] as RecordedQuery;
    expect(text).toMatch(/insert into "activity_days"/);
    expect(text).toMatch(
      /on conflict \("user_id","day"\) do update set "answer_count" = "activity_days"\."answer_count" \+ 1/,
    );
    expect(params).toEqual(['user-1', '2026-12-02', 1]);
  });
});
