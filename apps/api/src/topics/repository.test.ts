import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createTopicsRepository } from './repository.ts';

describe('listTopics', () => {
  it('counts only public, not retired Questions and keeps a Topic without Questions', async () => {
    const { db, queries } = createRecordingDb();
    await createTopicsRepository(db).listTopics();

    expect(queries).toHaveLength(1);
    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(/count\("questions"\."id"\)/);
    expect(text).toMatch(
      /left join "questions" on \("questions"\."topic_id" = "topics"\."id" and \(?"questions"\."visibility" = \$1 and "questions"\."retired_at" is null/,
    );
    expect(params).toEqual(['public']);
  });

  it('leaves out retired Topics and orders by the position in the seed', async () => {
    const { db, queries } = createRecordingDb();
    await createTopicsRepository(db).listTopics();

    const { text } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /where "topics"\."retired_at" is null group by "topics"\."id" order by "topics"\."sort_order" asc/,
    );
  });

  it('queries the database only on the first call', async () => {
    const { db, queries } = createRecordingDb();
    const repository = createTopicsRepository(db);

    await repository.listTopics();
    await repository.listTopics();

    expect(queries).toHaveLength(1);
  });

  it('maps a row and gives the count as a number', async () => {
    const { db } = createRecordingDb([
      [
        'topic-js',
        'javascript',
        'JavaScript',
        'JavaScript',
        'опис',
        'about',
        true,
        '12',
      ],
    ]);

    expect(await createTopicsRepository(db).listTopics()).toEqual([
      {
        id: 'topic-js',
        slug: 'javascript',
        nameUk: 'JavaScript',
        nameEn: 'JavaScript',
        descriptionUk: 'опис',
        descriptionEn: 'about',
        quizEnabled: true,
        questionCount: 12,
      },
    ]);
  });
});

describe('listProgress', () => {
  it('reads only the progress of this User for public, not retired Questions', async () => {
    const { db, queries } = createRecordingDb();
    await createTopicsRepository(db).listProgress('user-1');

    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(
      /from "question_progress" inner join "questions" on "questions"\."id" = "question_progress"\."question_id"/,
    );
    expect(text).toMatch(/"question_progress"\."user_id" = \$1/);
    expect(text).toMatch(
      /"questions"\."visibility" = \$2 and "questions"\."retired_at" is null/,
    );
    expect(params).toEqual(['user-1', 'public']);
  });

  it('maps a row with the status date as a Date', async () => {
    const { db } = createRecordingDb([
      ['topic-js', 'known', '2026-12-01T10:00:00.000Z'],
    ]);

    expect(await createTopicsRepository(db).listProgress('user-1')).toEqual([
      {
        topicId: 'topic-js',
        status: 'known',
        statusUpdatedAt: new Date('2026-12-01T10:00:00.000Z'),
      },
    ]);
  });
});
