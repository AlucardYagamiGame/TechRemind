import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createCollectionsRepository } from './repository.ts';

const OWNER = 'owner-1';
const COLLECTION = 'collection-1';
const CREATED = '2026-12-01T10:00:00.000Z';
const UPDATED = '2026-12-02T10:00:00.000Z';
const DATES = { createdAt: new Date(CREATED), updatedAt: new Date(UPDATED) };

function step(query: RecordedQuery): string {
  const text = query.text.toLowerCase();
  if (text === 'begin' || text === 'commit' || text === 'rollback') return text;
  if (text.includes('for update')) return 'lock owner';
  if (text.startsWith('select count')) return 'count';
  if (text.startsWith('insert into "collections"')) return 'insert';
  return text.split(' ')[0]!;
}

describe('listByOwner', () => {
  it('reads only the Collections of this owner and counts only the owner questions', async () => {
    const { db, queries } = createRecordingDb();
    await createCollectionsRepository(db).listByOwner(OWNER);

    expect(queries).toHaveLength(1);
    const { text, params } = queries[0]!;
    expect(text).toMatch(
      /left join "questions" on \("questions"\."collection_id" = "collections"\."id" and "questions"\."owner_id" = \$1\)/,
    );
    expect(text).toMatch(/where "collections"\."owner_id" = \$2 group by/);
    expect(params).toEqual([OWNER, OWNER]);
  });
});

describe('findByOwner', () => {
  it('looks up by the id and the owner together', async () => {
    const { db, queries } = createRecordingDb();
    await createCollectionsRepository(db).findByOwner(OWNER, COLLECTION);

    const { text, params } = queries[0]!;
    expect(text).toMatch(
      /where \("collections"\."id" = \$1 and "collections"\."owner_id" = \$2\)/,
    );
    expect(params).toEqual([COLLECTION, OWNER]);
  });
});

describe('create', () => {
  it('locks the owner, counts and inserts in ONE transaction', async () => {
    const { db, queries } = createRecordingDb((query) =>
      step(query) === 'count'
        ? [['2']]
        : step(query) === 'insert'
          ? [[COLLECTION, 'JS notes', CREATED, UPDATED]]
          : [],
    );

    const result = await createCollectionsRepository(db).create(
      OWNER,
      'JS notes',
      20,
    );

    expect(queries.map(step)).toEqual([
      'begin',
      'lock owner',
      'count',
      'insert',
      'commit',
    ]);
    expect(result).toEqual({
      status: 'ok',
      collection: { id: COLLECTION, title: 'JS notes', ...DATES },
    });
  });
});

describe('rename', () => {
  it('updates only the Collection of this owner', async () => {
    const { db, queries } = createRecordingDb([
      [COLLECTION, 'New title', CREATED, UPDATED],
    ]);

    const result = await createCollectionsRepository(db).rename(
      OWNER,
      COLLECTION,
      'New title',
    );

    const { text, params } = queries[0]!;
    expect(text).toMatch(
      /^update "collections" set "title" = \$1, "updated_at" = now\(\)/,
    );
    expect(text).toMatch(
      /where \("collections"\."id" = \$2 and "collections"\."owner_id" = \$3\)/,
    );
    expect(params).toEqual(['New title', COLLECTION, OWNER]);
    expect(result).toEqual({
      status: 'ok',
      collection: { id: COLLECTION, title: 'New title', ...DATES },
    });
  });
});

describe('delete', () => {
  it('deletes only the Collection of this owner', async () => {
    const { db, queries } = createRecordingDb([[COLLECTION]]);
    const deleted = await createCollectionsRepository(db).delete(
      OWNER,
      COLLECTION,
    );

    const { text, params } = queries[0]!;
    expect(text).toMatch(
      /^delete from "collections" where \("collections"\."id" = \$1 and "collections"\."owner_id" = \$2\)/,
    );
    expect(params).toEqual([COLLECTION, OWNER]);
    expect(deleted).toBe(true);
  });
});
