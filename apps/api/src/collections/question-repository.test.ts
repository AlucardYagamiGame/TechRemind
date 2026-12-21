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
});

describe('insertMany', () => {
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
});
