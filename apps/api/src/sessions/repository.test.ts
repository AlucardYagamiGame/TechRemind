import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createSessionsRepository } from './repository.ts';

describe('findTopics', () => {
  it('reads the asked Topics and leaves out retired ones', async () => {
    const { db, queries } = createRecordingDb([
      ['topic-js', 'javascript', true],
    ]);

    const found = await createSessionsRepository(db).findTopics([
      'javascript',
      'react',
    ]);

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /"topics"\."slug" in \(\$1, \$2\) and "topics"\."retired_at" is null/,
    );
    expect(params).toEqual(['javascript', 'react']);
    expect(found).toEqual([
      { id: 'topic-js', slug: 'javascript', quizEnabled: true },
    ]);
  });
});

describe('listQuestions', () => {
  it('reads public, not retired Questions of the Topics with the Topic slug', async () => {
    const { db, queries } = createRecordingDb();

    await createSessionsRepository(db).listQuestions(['topic-js']);

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /inner join "topics" on "questions"\."topic_id" = "topics"\."id"/,
    );
    expect(text).toMatch(
      /"questions"\."topic_id" in \(\$1\) and "questions"\."visibility" = \$2 and "questions"\."retired_at" is null/,
    );
    expect(params).toEqual(['topic-js', 'public']);
  });
});

describe('listProgress', () => {
  it('reads only the progress of this User for the asked Questions', async () => {
    const { db, queries } = createRecordingDb([
      ['question-1', 'known', '2026-12-01T10:00:00.000Z'],
    ]);

    const found = await createSessionsRepository(db).listProgress('user-1', [
      'question-1',
    ]);

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /"question_progress"\."user_id" = \$1 and "question_progress"\."question_id" in \(\$2\)/,
    );
    expect(params).toEqual(['user-1', 'question-1']);
    expect(found).toEqual([
      {
        questionId: 'question-1',
        status: 'known',
        statusUpdatedAt: new Date('2026-12-01T10:00:00.000Z'),
      },
    ]);
  });
});

describe('listQuizOptions', () => {
  it('reads the options of the asked Questions', async () => {
    const { db, queries } = createRecordingDb([
      ['question-1', 'так', 'yes', true],
    ]);

    const found = await createSessionsRepository(db).listQuizOptions([
      'question-1',
    ]);

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /from "quiz_options" where "quiz_options"\."question_id" in \(\$1\)/,
    );
    expect(params).toEqual(['question-1']);
    expect(found).toEqual([
      {
        questionId: 'question-1',
        textUk: 'так',
        textEn: 'yes',
        isCorrect: true,
      },
    ]);
  });
});

describe('listAllQuestions', () => {
  it('reads public, not retired Questions of not retired Topics', async () => {
    const { db, queries } = createRecordingDb();

    await createSessionsRepository(db).listAllQuestions();

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /"questions"\."visibility" = \$1 and "questions"\."retired_at" is null and "topics"\."retired_at" is null/,
    );
    expect(params).toEqual(['public']);
  });
});

describe('listAllProgress', () => {
  it('reads the progress of this User only', async () => {
    const { db, queries } = createRecordingDb();

    await createSessionsRepository(db).listAllProgress('user-1');

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(/"question_progress"\."user_id" = \$1/);
    expect(params).toEqual(['user-1']);
  });
});

describe('countOwnedCollections', () => {
  it('counts only the Collections of this owner among the asked ids', async () => {
    const { db, queries } = createRecordingDb([['2']]);

    const total = await createSessionsRepository(db).countOwnedCollections(
      'owner-1',
      ['c-1', 'c-2'],
    );

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /"collections"\."owner_id" = \$1 and "collections"\."id" in \(\$2, \$3\)/,
    );
    expect(params).toEqual(['owner-1', 'c-1', 'c-2']);
    expect(total).toBe(2);
  });

  it('gives 0 when nothing matches', async () => {
    const { db } = createRecordingDb();
    expect(
      await createSessionsRepository(db).countOwnedCollections('owner-1', [
        'c-1',
      ]),
    ).toBe(0);
  });
});

describe('listCollectionQuestions', () => {
  it('reads only private Questions of this owner in the asked Collections', async () => {
    const { db, queries } = createRecordingDb();

    await createSessionsRepository(db).listCollectionQuestions('owner-1', [
      'c-1',
    ]);

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /left join "topics" on "questions"\."topic_id" = "topics"\."id"/,
    );
    expect(text).toMatch(
      /"questions"\."owner_id" = \$1 and "questions"\."collection_id" in \(\$2\) and "questions"\."visibility" = \$3/,
    );
    expect(params).toEqual(['owner-1', 'c-1', 'private']);
  });
});
