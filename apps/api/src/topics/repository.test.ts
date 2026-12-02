import { describe, expect, it } from 'vitest';
import { createRecordingDb, type RecordedQuery } from '../test-support/recording-db.ts';
import { createTopicsRepository } from './repository.ts';

describe('listTopics', () => {
  it('counts only public, not retired Questions and keeps a Topic without Questions', async () => {
    const { db, queries } = createRecordingDb();
    await createTopicsRepository(db).listTopics();

    expect(queries).toHaveLength(1);
    const { text, params } = queries[0] as RecordedQuery;
    expect(text).toMatch(/count\("questions"\."id"\)/);
    expect(text).toMatch(
      /left join "questions" on \("questions"\."topic_id" = "topics"\."id" and "questions"\."visibility" = \$1 and "questions"\."retired_at" is null\)/,
    );
    expect(params).toEqual(['public']);
  });

  it('leaves out retired Topics and orders by the position in the seed', async () => {
    const { db, queries } = createRecordingDb();
    await createTopicsRepository(db).listTopics();

    const { text } = queries[0] as RecordedQuery;
    expect(text).toMatch(/where "topics"\."retired_at" is null group by "topics"\."id" order by "topics"\."sort_order" asc/);
  });

  it('maps a row and gives the count as a number', async () => {
    const { db } = createRecordingDb([['javascript', 'JavaScript', 'JavaScript', 'опис', 'about', true, '12']]);

    expect(await createTopicsRepository(db).listTopics()).toEqual([
      {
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
