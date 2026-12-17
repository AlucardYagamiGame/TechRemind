import { describe, expect, it } from 'vitest';
import {
  createRecordingDb,
  type RecordedQuery,
} from '../test-support/recording-db.ts';
import { createCollectionsRepository } from './repository.ts';

const OWNER = 'owner-1';
const OTHER = 'owner-2';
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

function titleTakenError() {
  return Object.assign(new Error('duplicate key'), {
    code: '23505',
    constraint: 'collections_owner_id_lower_title_unique',
  });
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

  it('counts the questions of each language and orders by creation', async () => {
    const { db, queries } = createRecordingDb();
    await createCollectionsRepository(db).listByOwner(OWNER);

    const { text } = queries[0]!;
    expect(text).toMatch(
      /count\("questions"\."id"\) filter \(where "questions"\."prompt_uk" <> ''\)/,
    );
    expect(text).toMatch(
      /count\("questions"\."id"\) filter \(where "questions"\."prompt_en" <> ''\)/,
    );
    expect(text).toMatch(
      /order by "collections"\."created_at" asc, "collections"\."id" asc/,
    );
  });

  it('maps a row and gives the counts as numbers', async () => {
    const { db } = createRecordingDb([
      [COLLECTION, 'JS notes', CREATED, UPDATED, '12', '12', '5'],
    ]);

    expect(await createCollectionsRepository(db).listByOwner(OWNER)).toEqual([
      {
        id: COLLECTION,
        title: 'JS notes',
        ...DATES,
        questionCount: 12,
        ukCount: 12,
        enCount: 5,
      },
    ]);
  });

  it('gives an empty list when the owner has no Collections', async () => {
    const { db } = createRecordingDb();
    expect(await createCollectionsRepository(db).listByOwner(OWNER)).toEqual(
      [],
    );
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

  it('gives null when the owner has no such Collection', async () => {
    const { db } = createRecordingDb();
    expect(
      await createCollectionsRepository(db).findByOwner(OTHER, COLLECTION),
    ).toBeNull();
  });

  it('maps the row of the owner', async () => {
    const { db } = createRecordingDb([
      [COLLECTION, 'JS notes', CREATED, UPDATED],
    ]);
    expect(
      await createCollectionsRepository(db).findByOwner(OWNER, COLLECTION),
    ).toEqual({ id: COLLECTION, title: 'JS notes', ...DATES });
  });
});

describe('countByOwner', () => {
  it('counts only the Collections of this owner', async () => {
    const { db, queries } = createRecordingDb([['3']]);
    const total = await createCollectionsRepository(db).countByOwner(OWNER);

    const { text, params } = queries[0]!;
    expect(text).toMatch(/where "collections"\."owner_id" = \$1/);
    expect(params).toEqual([OWNER]);
    expect(total).toBe(3);
  });

  it('gives 0 when there is no row', async () => {
    const { db } = createRecordingDb();
    expect(await createCollectionsRepository(db).countByOwner(OWNER)).toBe(0);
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

  it('puts the owner id in the lock, the count and the insert', async () => {
    const { db, queries } = createRecordingDb((query) =>
      step(query) === 'count'
        ? [['0']]
        : [[COLLECTION, 'JS notes', CREATED, UPDATED]],
    );
    await createCollectionsRepository(db).create(OWNER, 'JS notes', 20);

    const byStep = Object.fromEntries(
      queries.map((query) => [step(query), query]),
    );
    expect(byStep['lock owner']!.params).toEqual([OWNER]);
    expect(byStep['count']!.params).toEqual([OWNER]);
    expect(byStep['insert']!.params).toContain(OWNER);
    expect(byStep['insert']!.params).toContain('JS notes');
  });

  it('refuses at the limit without inserting', async () => {
    const { db, queries } = createRecordingDb((query) =>
      step(query) === 'count' ? [['20']] : [],
    );

    const result = await createCollectionsRepository(db).create(
      OWNER,
      'JS notes',
      20,
    );

    expect(result).toEqual({ status: 'limit_reached' });
    expect(queries.map(step)).toEqual([
      'begin',
      'lock owner',
      'count',
      'commit',
    ]);
  });

  it('allows the last Collection below the limit', async () => {
    const { db } = createRecordingDb((query) =>
      step(query) === 'count'
        ? [['19']]
        : step(query) === 'insert'
          ? [[COLLECTION, 'JS notes', CREATED, UPDATED]]
          : [],
    );
    const result = await createCollectionsRepository(db).create(
      OWNER,
      'JS notes',
      20,
    );
    expect(result.status).toBe('ok');
  });

  it('reports a title that this owner already has', async () => {
    const { db, queries } = createRecordingDb((query) => {
      if (step(query) === 'insert') throw titleTakenError();
      return step(query) === 'count' ? [['1']] : [];
    });

    const result = await createCollectionsRepository(db).create(
      OWNER,
      'JS notes',
      20,
    );

    expect(result).toEqual({ status: 'title_taken' });
    expect(queries.map(step)).toContain('rollback');
  });

  it('passes on any other database error', async () => {
    const { db } = createRecordingDb((query) => {
      if (step(query) === 'insert') throw new Error('connection lost');
      return step(query) === 'count' ? [['1']] : [];
    });

    await expect(
      createCollectionsRepository(db).create(OWNER, 'JS notes', 20),
    ).rejects.toThrow();
  });

  it('does not treat another unique violation as a taken title', async () => {
    const { db } = createRecordingDb((query) => {
      if (step(query) === 'insert')
        throw Object.assign(new Error('duplicate key'), {
          code: '23505',
          constraint: 'users_email_unique',
        });
      return step(query) === 'count' ? [['1']] : [];
    });

    await expect(
      createCollectionsRepository(db).create(OWNER, 'JS notes', 20),
    ).rejects.toThrow();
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

  it('gives not_found for a Collection of another owner', async () => {
    const { db } = createRecordingDb();
    expect(
      await createCollectionsRepository(db).rename(OTHER, COLLECTION, 'Title'),
    ).toEqual({ status: 'not_found' });
  });

  it('reports a title that this owner already has', async () => {
    const { db } = createRecordingDb(() => {
      throw titleTakenError();
    });
    expect(
      await createCollectionsRepository(db).rename(OWNER, COLLECTION, 'Title'),
    ).toEqual({ status: 'title_taken' });
  });

  it('finds a taken title in the cause of a wrapped error', async () => {
    const { db } = createRecordingDb(() => {
      throw new Error('wrapper', { cause: titleTakenError() });
    });
    expect(
      await createCollectionsRepository(db).rename(OWNER, COLLECTION, 'Title'),
    ).toEqual({ status: 'title_taken' });
  });

  it('passes on any other database error', async () => {
    const { db } = createRecordingDb(() => {
      throw new Error('connection lost');
    });
    await expect(
      createCollectionsRepository(db).rename(OWNER, COLLECTION, 'Title'),
    ).rejects.toThrow();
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

  it('gives false for a Collection of another owner', async () => {
    const { db } = createRecordingDb();
    expect(
      await createCollectionsRepository(db).delete(OTHER, COLLECTION),
    ).toBe(false);
  });
});
