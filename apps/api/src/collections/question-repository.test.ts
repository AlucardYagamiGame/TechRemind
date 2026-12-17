import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import {
  createQuestionsRepository,
  type QuestionContent,
} from './question-repository.ts';

const OWNER = 'owner-1';
const OTHER = 'owner-2';
const COLLECTION = 'collection-1';
const QUESTION = 'question-1';
const CREATED = '2026-12-01T10:00:00.000Z';

const ROW = [QUESTION, 'Q uk', 'Q en', 'A uk', 'A en', null, 'Why', 4, CREATED];
const MAPPED = {
  id: QUESTION,
  promptUk: 'Q uk',
  promptEn: 'Q en',
  answerUk: 'A uk',
  answerEn: 'A en',
  explanationUk: null,
  explanationEn: 'Why',
  sortOrder: 4,
  createdAt: new Date(CREATED),
};

const CONTENT: QuestionContent = {
  promptUk: '',
  promptEn: 'What is a closure?',
  answerUk: '',
  answerEn: 'A function with its scope.',
  explanationUk: null,
  explanationEn: null,
};

const SCOPE =
  /"questions"\."owner_id" = \$\d and "questions"\."collection_id" = \$\d and "questions"\."visibility" = \$\d/;

function step(query: RecordedQuery): string {
  const text = query.text.toLowerCase();
  if (text === 'begin' || text === 'commit' || text === 'rollback') return text;
  if (text.includes('for update')) return 'lock collection';
  if (text.startsWith('select count')) return 'count';
  if (text.startsWith('insert into "questions"')) return 'insert';
  return text.split(' ')[0]!;
}

function rowsForInsert(total: string, lastOrder: string, locked = true) {
  return (query: RecordedQuery): unknown[][] => {
    const name = step(query);
    if (name === 'lock collection') return locked ? [[COLLECTION]] : [];
    if (name === 'count') return [[total, lastOrder]];
    if (name === 'insert') return [ROW, ROW];
    return [];
  };
}

describe('listInCollection', () => {
  it('reads only private Questions of this owner in this Collection', async () => {
    const { db, queries } = createRecordingDb();
    await createQuestionsRepository(db).listInCollection(OWNER, COLLECTION);

    const { text, params } = queries[0]!;
    expect(text).toMatch(SCOPE);
    expect(params).toEqual([OWNER, COLLECTION, 'private']);
    expect(text).toMatch(
      /order by "questions"\."sort_order" asc, "questions"\."created_at" asc/,
    );
  });

  it('maps a row', async () => {
    const { db } = createRecordingDb([ROW]);
    expect(
      await createQuestionsRepository(db).listInCollection(OWNER, COLLECTION),
    ).toEqual([MAPPED]);
  });
});

describe('findInCollection', () => {
  it('looks up by the id, the owner and the Collection together', async () => {
    const { db, queries } = createRecordingDb();
    await createQuestionsRepository(db).findInCollection(
      OWNER,
      COLLECTION,
      QUESTION,
    );

    const { text, params } = queries[0]!;
    expect(text).toMatch(/"questions"\."id" = \$1 and/);
    expect(text).toMatch(SCOPE);
    expect(params).toEqual([QUESTION, OWNER, COLLECTION, 'private']);
  });

  it('gives null for a Question of another owner or Collection', async () => {
    const { db } = createRecordingDb();
    expect(
      await createQuestionsRepository(db).findInCollection(
        OTHER,
        COLLECTION,
        QUESTION,
      ),
    ).toBeNull();
  });

  it('maps the row it finds', async () => {
    const { db } = createRecordingDb([ROW]);
    expect(
      await createQuestionsRepository(db).findInCollection(
        OWNER,
        COLLECTION,
        QUESTION,
      ),
    ).toEqual(MAPPED);
  });
});

describe('listPromptsByOwner', () => {
  it('reads only the prompts of private Questions of this owner', async () => {
    const { db, queries } = createRecordingDb([[QUESTION, 'Q uk', 'Q en']]);
    const rows = await createQuestionsRepository(db).listPromptsByOwner(OWNER);

    const { text, params } = queries[0]!;
    expect(text).toMatch(
      /^select "id", "prompt_uk", "prompt_en" from "questions" where \("questions"\."owner_id" = \$1 and "questions"\."visibility" = \$2\)/,
    );
    expect(params).toEqual([OWNER, 'private']);
    expect(rows).toEqual([
      { id: QUESTION, promptUk: 'Q uk', promptEn: 'Q en' },
    ]);
  });
});

describe('insertMany', () => {
  it('locks the Collection, counts and inserts in ONE transaction', async () => {
    const { db, queries } = createRecordingDb(rowsForInsert('2', '5'));
    const result = await createQuestionsRepository(db).insertMany(
      OWNER,
      COLLECTION,
      [CONTENT, CONTENT],
      100,
    );

    expect(queries.map(step)).toEqual([
      'begin',
      'lock collection',
      'count',
      'insert',
      'commit',
    ]);
    expect(result).toEqual({ status: 'ok', questions: [MAPPED, MAPPED] });
  });

  it('locks only a Collection of this owner and counts only their Questions', async () => {
    const { db, queries } = createRecordingDb(rowsForInsert('0', '-1'));
    await createQuestionsRepository(db).insertMany(
      OWNER,
      COLLECTION,
      [CONTENT],
      100,
    );

    const byStep = Object.fromEntries(
      queries.map((query) => [step(query), query]),
    );
    expect(byStep['lock collection']!.text).toMatch(
      /"collections"\."id" = \$1 and "collections"\."owner_id" = \$2/,
    );
    expect(byStep['lock collection']!.params).toEqual([COLLECTION, OWNER]);
    expect(byStep['count']!.params).toEqual([OWNER, COLLECTION, 'private']);
  });

  it('inserts private Questions with the owner and the Collection and no Topic', async () => {
    const { db, queries } = createRecordingDb(rowsForInsert('0', '-1'));
    await createQuestionsRepository(db).insertMany(
      OWNER,
      COLLECTION,
      [CONTENT],
      100,
    );

    const { params } = queries.find((query) => step(query) === 'insert')!;
    expect(params).toEqual(
      expect.arrayContaining([OWNER, COLLECTION, 'private']),
    );
    expect(params).toEqual(
      expect.arrayContaining([
        'What is a closure?',
        'A function with its scope.',
      ]),
    );
  });

  it('continues the order after the last Question', async () => {
    const { db, queries } = createRecordingDb(rowsForInsert('3', '7'));
    await createQuestionsRepository(db).insertMany(
      OWNER,
      COLLECTION,
      [CONTENT, CONTENT],
      100,
    );

    const { params } = queries.find((query) => step(query) === 'insert')!;
    expect(params.filter((value) => value === 8 || value === 9)).toEqual([
      8, 9,
    ]);
  });

  it('starts the order at 0 in an empty Collection', async () => {
    const { db, queries } = createRecordingDb(rowsForInsert('0', '-1'));
    await createQuestionsRepository(db).insertMany(
      OWNER,
      COLLECTION,
      [CONTENT],
      100,
    );

    const { params } = queries.find((query) => step(query) === 'insert')!;
    expect(params).toContain(0);
  });

  it('gives not_found for a Collection of another owner and inserts nothing', async () => {
    const { db, queries } = createRecordingDb(rowsForInsert('0', '-1', false));
    const result = await createQuestionsRepository(db).insertMany(
      OTHER,
      COLLECTION,
      [CONTENT],
      100,
    );

    expect(result).toEqual({ status: 'not_found' });
    expect(queries.map(step)).toEqual(['begin', 'lock collection', 'commit']);
  });

  it('refuses when the new Questions would pass the limit', async () => {
    const { db, queries } = createRecordingDb(rowsForInsert('99', '98'));
    const result = await createQuestionsRepository(db).insertMany(
      OWNER,
      COLLECTION,
      [CONTENT, CONTENT],
      100,
    );

    expect(result).toEqual({ status: 'limit_reached' });
    expect(queries.map(step)).not.toContain('insert');
  });

  it('allows filling the Collection up to the limit exactly', async () => {
    const { db } = createRecordingDb(rowsForInsert('98', '97'));
    const result = await createQuestionsRepository(db).insertMany(
      OWNER,
      COLLECTION,
      [CONTENT, CONTENT],
      100,
    );
    expect(result.status).toBe('ok');
  });

  it('inserts nothing for an empty list', async () => {
    const { db, queries } = createRecordingDb(rowsForInsert('0', '-1'));
    const result = await createQuestionsRepository(db).insertMany(
      OWNER,
      COLLECTION,
      [],
      100,
    );

    expect(result).toEqual({ status: 'ok', questions: [] });
    expect(queries.map(step)).not.toContain('insert');
  });

  it('passes on a database error and rolls back', async () => {
    const { db, queries } = createRecordingDb((query) => {
      if (step(query) === 'insert') throw new Error('check violation');
      return rowsForInsert('0', '-1')(query);
    });

    await expect(
      createQuestionsRepository(db).insertMany(
        OWNER,
        COLLECTION,
        [CONTENT],
        100,
      ),
    ).rejects.toThrow();
    expect(queries.map(step)).toContain('rollback');
  });
});

describe('update', () => {
  it('updates only a Question of this owner in this Collection', async () => {
    const { db, queries } = createRecordingDb([ROW]);
    const result = await createQuestionsRepository(db).update(
      OWNER,
      COLLECTION,
      QUESTION,
      CONTENT,
    );

    const { text, params } = queries[0]!;
    expect(text).toMatch(/^update "questions" set /);
    expect(text).toMatch(/"questions"\."id" = \$\d+ and/);
    expect(text).toMatch(SCOPE);
    expect(params.slice(-4)).toEqual([QUESTION, OWNER, COLLECTION, 'private']);
    expect(params).toContain('What is a closure?');
    expect(result).toEqual(MAPPED);
  });

  it('gives null for a Question of another owner or Collection', async () => {
    const { db } = createRecordingDb();
    expect(
      await createQuestionsRepository(db).update(
        OTHER,
        COLLECTION,
        QUESTION,
        CONTENT,
      ),
    ).toBeNull();
  });

  it('does not change the owner, the Collection or the visibility', async () => {
    const { db, queries } = createRecordingDb([ROW]);
    await createQuestionsRepository(db).update(
      OWNER,
      COLLECTION,
      QUESTION,
      CONTENT,
    );

    const setPart = queries[0]!.text.split(' where ')[0]!;
    expect(setPart).not.toMatch(/owner_id|collection_id|visibility/);
  });
});

describe('delete', () => {
  it('deletes only a Question of this owner in this Collection', async () => {
    const { db, queries } = createRecordingDb([[QUESTION]]);
    const deleted = await createQuestionsRepository(db).delete(
      OWNER,
      COLLECTION,
      QUESTION,
    );

    const { text, params } = queries[0]!;
    expect(text).toMatch(/^delete from "questions" where /);
    expect(text).toMatch(SCOPE);
    expect(params).toEqual([QUESTION, OWNER, COLLECTION, 'private']);
    expect(deleted).toBe(true);
  });

  it('gives false for a Question of another owner or Collection', async () => {
    const { db } = createRecordingDb();
    expect(
      await createQuestionsRepository(db).delete(OTHER, COLLECTION, QUESTION),
    ).toBe(false);
  });
});
