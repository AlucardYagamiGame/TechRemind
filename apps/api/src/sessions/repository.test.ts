import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createSessionsRepository } from './repository.ts';

const questionRow = (id: string, topicId: string) => [
  id,
  id,
  'javascript',
  'питання',
  'prompt',
  'відповідь',
  'answer',
  null,
  null,
  null,
  topicId,
];

describe('findTopics', () => {
  it('loads not retired Topics once and gives only the asked ones', async () => {
    const { db, queries } = createRecordingDb([
      ['topic-js', 'javascript', true],
      ['topic-css', 'css', false],
    ]);
    const repository = createSessionsRepository(db);

    const found = await repository.findTopics(['javascript', 'react']);
    await repository.findTopics(['css']);

    expect(queries).toHaveLength(1);
    expect((queries[0] as RecordedQuery).text).toMatch(
      /from "topics" where "topics"\."retired_at" is null$/,
    );
    expect(found).toEqual([
      { id: 'topic-js', slug: 'javascript', quizEnabled: true },
    ]);
  });
});

describe('listQuestions and listAllQuestions', () => {
  it('load public, not retired Questions of not retired Topics once', async () => {
    const { db, queries } = createRecordingDb([
      questionRow('q-1', 'topic-js'),
      questionRow('q-2', 'topic-css'),
    ]);
    const repository = createSessionsRepository(db);

    const ofTopic = await repository.listQuestions(['topic-js']);
    const all = await repository.listAllQuestions();

    expect(queries).toHaveLength(1);
    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /inner join "topics" on "questions"\."topic_id" = "topics"\."id"/,
    );
    expect(text).toMatch(
      /"questions"\."visibility" = \$1 and "questions"\."retired_at" is null\) and "topics"\."retired_at" is null/,
    );
    expect(params).toEqual(['public']);
    expect(ofTopic.map((question) => question.id)).toEqual(['q-1']);
    expect(all.map((question) => question.id)).toEqual(['q-1', 'q-2']);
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
