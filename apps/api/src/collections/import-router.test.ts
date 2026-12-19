import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import { collectionLimits } from '../config/collection-limits.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import {
  createAiCleanLimiters,
  createCollectionsLimiter,
} from '../http/rate-limit.ts';
import { createApp } from '../server.ts';
import type { ImportCleaner } from './import-cleaner.ts';
import {
  createImportRouter,
  type ImportRouterOptions,
} from './import-router.ts';
import { createImportService } from './import-service.ts';
import type { QuestionRow } from './question-repository.ts';

const people: Record<string, { userId: string; role: 'user' | 'admin' }> = {
  'admin-a': { userId: 'owner-a', role: 'admin' },
  'admin-b': { userId: 'owner-b', role: 'admin' },
  user: { userId: 'owner-u', role: 'user' },
};

const findSessionUser: AuthService['findSessionUser'] = (token) => {
  const person = people[token];
  return Promise.resolve(
    person
      ? {
          user: {
            email: `${token}@example.com`,
            role: person.role,
            avatarUrl: null,
          },
          userId: person.userId,
          extended: false,
        }
      : undefined,
  );
};

interface Stored extends QuestionRow {
  ownerId: string;
  collectionId: string;
}

interface SetupExtra {
  cleaner?: ImportCleaner;
  aiLimiters?: ImportRouterOptions['aiLimiters'];
}

function setup(
  limiter = createCollectionsLimiter(),
  { cleaner, aiLimiters }: SetupExtra = {},
) {
  const owners = new Map<string, string>();
  const store: Stored[] = [];
  const calls = { count: 0 };

  const importRouter = createImportRouter({
    service: createImportService({
      collections: {
        findByOwner: (ownerId, id) => {
          calls.count += 1;
          return Promise.resolve(
            owners.get(id) === ownerId
              ? { id, title: 't', createdAt: new Date(), updatedAt: new Date() }
              : null,
          );
        },
      },
      questions: {
        listInCollection: (ownerId, collectionId) =>
          Promise.resolve(
            store.filter(
              (row) =>
                row.ownerId === ownerId && row.collectionId === collectionId,
            ),
          ),
        listPromptsByOwner: (ownerId) =>
          Promise.resolve(store.filter((row) => row.ownerId === ownerId)),
        insertMany: (ownerId, collectionId, items) => {
          const created = items.map((item) => ({
            ...item,
            id: randomUUID(),
            sortOrder: store.length,
            createdAt: new Date(),
            ownerId,
            collectionId,
          }));
          store.push(...created);
          return Promise.resolve({ status: 'ok', questions: created });
        },
      },
      cleaner,
    }),
    optionalUser: createOptionalUser({
      service: { findSessionUser },
      isProduction: false,
    }),
    limiter,
    ...(aiLimiters ? { aiLimiters } : {}),
  });

  const addCollection = (ownerId: string) => {
    const id = randomUUID();
    owners.set(id, ownerId);
    return id;
  };
  const addQuestion = (
    ownerId: string,
    collectionId: string,
    fields: Partial<QuestionRow> = {},
  ) => {
    store.push({
      id: randomUUID(),
      promptUk: '',
      promptEn: 'Existing question',
      answerUk: '',
      answerEn: 'Answer',
      explanationUk: null,
      explanationEn: null,
      sortOrder: store.length,
      createdAt: new Date(),
      ownerId,
      collectionId,
      ...fields,
    });
  };

  return {
    app: createApp({ importRouter }),
    store,
    calls,
    addCollection,
    addQuestion,
  };
}

const A = 'auth=admin-a';
const B = 'auth=admin-b';
const preview = (id: string) => `/api/collections/${id}/import/preview`;
const confirm = (id: string) => `/api/collections/${id}/import/confirm`;
const cleanPath = (id: string) => `/api/collections/${id}/import/clean`;
const paths = { preview, confirm, clean: cleanPath };

const file = (...blocks: string[]) => `lang: en\n\n${blocks.join('\n\n')}\n`;
const block = (prompt: string, answer = 'An answer', explanation = '') =>
  `## ${prompt}\n${answer}${explanation ? `\nExplanation: ${explanation}` : ''}`;

describe('access', () => {
  const endpoints = ['preview', 'confirm', 'clean'] as const;

  it.each(endpoints)('refuses a Guest on %s', async (name) => {
    const { app, calls } = setup();
    const id = randomUUID();
    const response = await request(app)
      .post(paths[name](id))
      .send({ content: file(block('Q')) });
    expect(response.status).toBe(401);
    expect(calls.count).toBe(0);
  });

  it.each(endpoints)('refuses a User on %s', async (name) => {
    const { app, calls } = setup();
    const id = randomUUID();
    const response = await request(app)
      .post(paths[name](id))
      .set('Cookie', 'auth=user')
      .send({ content: file(block('Q')) });
    expect(response.status).toBe(403);
    expect(calls.count).toBe(0);
  });
});

describe('POST /api/collections/:id/import/preview', () => {
  it('parses the file and writes nothing', async () => {
    const { app, addCollection, store } = setup();
    const collection = addCollection('owner-a');

    const response = await request(app)
      .post(preview(collection))
      .set('Cookie', A)
      .send({
        content: file(
          block('What is a closure?', 'A function', 'Scope'),
          block('What is a promise?'),
        ),
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      language: 'en',
      items: [
        {
          line: 3,
          prompt: 'What is a closure?',
          answer: 'A function',
          explanation: 'Scope',
          verdict: 'ok',
        },
        {
          line: 7,
          prompt: 'What is a promise?',
          answer: 'An answer',
          explanation: '',
          verdict: 'ok',
        },
      ],
      errors: [],
    });
    expect(store).toHaveLength(0);
  });

  it('flags an exact duplicate of a Question in any Collection of the owner', async () => {
    const { app, addCollection, addQuestion } = setup();
    const other = addCollection('owner-a');
    const target = addCollection('owner-a');
    addQuestion('owner-a', other, { promptEn: 'What is a closure?' });

    const response = await request(app)
      .post(preview(target))
      .set('Cookie', A)
      .send({
        content: file(block('  WHAT is a   closure?? '), block('New one')),
      });

    expect(
      response.body.items.map((item: { verdict: string }) => item.verdict),
    ).toEqual(['exact', 'ok']);
  });

  it('flags a prompt repeated inside the file', async () => {
    const { app, addCollection } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(preview(collection))
      .set('Cookie', A)
      .send({ content: file(block('Same'), block('same?'), block('Other')) });
    expect(
      response.body.items.map((item: { verdict: string }) => item.verdict),
    ).toEqual(['ok', 'repeated_in_file', 'ok']);
  });

  it('compares only the language of the file', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    addQuestion('owner-a', collection, { promptEn: 'Closure', promptUk: '' });
    const response = await request(app)
      .post(preview(collection))
      .set('Cookie', A)
      .send({ content: 'lang: uk\n\n## Closure\nВідповідь\n' });
    expect(response.body.items[0].verdict).toBe('ok');
  });

  it('does not treat a Question of another account as a duplicate', async () => {
    const { app, addCollection, addQuestion } = setup();
    const theirs = addCollection('owner-a');
    addQuestion('owner-a', theirs, { promptEn: 'What is a closure?' });
    const mine = addCollection('owner-b');
    const response = await request(app)
      .post(preview(mine))
      .set('Cookie', B)
      .send({ content: file(block('What is a closure?')) });
    expect(response.body.items[0].verdict).toBe('ok');
  });

  it('reports format errors with their lines', async () => {
    const { app, addCollection } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(preview(collection))
      .set('Cookie', A)
      .send({ content: '## No language line\nAnswer\n' });
    expect(response.status).toBe(200);
    expect(response.body.language).toBeNull();
    expect(response.body.errors).toEqual([
      { line: 1, code: 'missing_language' },
    ]);
  });

  it('gives 404 for the Collection of another account', async () => {
    const { app, addCollection } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(preview(collection))
      .set('Cookie', B)
      .send({ content: file(block('Q')) });
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });

  it.each([
    ['no body', undefined],
    ['no content', {}],
    ['content that is not text', { content: 5 }],
    ['another field', { content: 'lang: en', ownerId: 'owner-b' }],
    ['content over 100000 characters', { content: 'a'.repeat(100_001) }],
  ])('refuses %s', async (_name, body) => {
    const { app, addCollection } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(preview(collection))
      .set('Cookie', A)
      .send(body);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
  });

  it('gives 400 for an id that is not a uuid', async () => {
    const { app } = setup();
    const response = await request(app)
      .post('/api/collections/nope/import/preview')
      .set('Cookie', A)
      .send({ content: file(block('Q')) });
    expect(response.status).toBe(400);
  });

  it('refuses a file with more items than one import allows', async () => {
    const { app, addCollection } = setup();
    const collection = addCollection('owner-a');
    const blocks = Array.from(
      { length: collectionLimits.admin.itemsPerImport + 1 },
      (_, index) => block(`Question ${index}`),
    );
    const response = await request(app)
      .post(preview(collection))
      .set('Cookie', A)
      .send({ content: file(...blocks) });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('limit_reached');
  });

  it('refuses a file that would pass the Collection limit', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    for (
      let i = 0;
      i < collectionLimits.admin.questionsPerCollection - 1;
      i += 1
    )
      addQuestion('owner-a', collection, { promptEn: `Old ${i}` });
    const response = await request(app)
      .post(preview(collection))
      .set('Cookie', A)
      .send({ content: file(block('New one'), block('New two')) });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('limit_reached');
  });
});

describe('POST /api/collections/:id/import/confirm', () => {
  it('adds the items in the language of the file and leaves the other empty', async () => {
    const { app, addCollection, store } = setup();
    const collection = addCollection('owner-a');

    const response = await request(app)
      .post(confirm(collection))
      .set('Cookie', A)
      .send({
        content: `lang: uk\n\n## Що таке замикання?\nФункція\nExplanation: Область\n\n## Що таке проміс?\nОб'єкт\n`,
      });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ added: 2, skipped: [] });
    expect(store).toHaveLength(2);
    expect(store[0]).toMatchObject({
      ownerId: 'owner-a',
      collectionId: collection,
      promptUk: 'Що таке замикання?',
      promptEn: '',
      answerUk: 'Функція',
      answerEn: '',
      explanationUk: 'Область',
      explanationEn: null,
    });
    expect(store[1]).toMatchObject({ explanationUk: null });
  });

  it('adds only the ok items and lists the skipped ones', async () => {
    const { app, addCollection, addQuestion, store } = setup();
    const collection = addCollection('owner-a');
    addQuestion('owner-a', collection, { promptEn: 'Known' });

    const response = await request(app)
      .post(confirm(collection))
      .set('Cookie', A)
      .send({ content: file(block('Known'), block('Fresh'), block('fresh')) });

    expect(response.body).toEqual({
      added: 1,
      skipped: [
        { line: 3, reason: 'exact' },
        { line: 9, reason: 'repeated_in_file' },
      ],
    });
    expect(store.map((row) => row.promptEn)).toEqual(['Known', 'Fresh']);
  });

  it('adds the Duplicates too when the owner asks for them', async () => {
    const { app, addCollection, addQuestion, store } = setup();
    const collection = addCollection('owner-a');
    addQuestion('owner-a', collection, { promptEn: 'Known' });

    const response = await request(app)
      .post(confirm(collection))
      .set('Cookie', A)
      .send({
        content: file(block('Known'), block('Fresh'), block('fresh')),
        includeDuplicates: true,
      });

    expect(response.body).toEqual({ added: 3, skipped: [] });
    expect(store.map((row) => row.promptEn)).toEqual([
      'Known',
      'Known',
      'Fresh',
      'fresh',
    ]);
  });

  it('refuses Duplicates that would pass the Collection limit', async () => {
    const { app, addCollection, addQuestion, store } = setup();
    const collection = addCollection('owner-a');
    for (
      let i = 0;
      i < collectionLimits.admin.questionsPerCollection - 1;
      i += 1
    )
      addQuestion('owner-a', collection, { promptEn: `Old ${i}` });

    const response = await request(app)
      .post(confirm(collection))
      .set('Cookie', A)
      .send({
        content: file(block('Old 0'), block('New one')),
        includeDuplicates: true,
      });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('limit_reached');
    expect(store).toHaveLength(
      collectionLimits.admin.questionsPerCollection - 1,
    );
  });

  it('skips everything when the same file is confirmed twice', async () => {
    const { app, addCollection, store } = setup();
    const collection = addCollection('owner-a');
    const content = file(block('One'), block('Two'));
    await request(app)
      .post(confirm(collection))
      .set('Cookie', A)
      .send({ content });
    const again = await request(app)
      .post(confirm(collection))
      .set('Cookie', A)
      .send({ content });
    expect(again.body.added).toBe(0);
    expect(again.body.skipped).toHaveLength(2);
    expect(store).toHaveLength(2);
  });

  it('writes nothing when the file has format errors', async () => {
    const { app, addCollection, store } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(confirm(collection))
      .set('Cookie', A)
      .send({ content: `lang: en\n\n${block('Good')}\n\n## Bad\n` });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(store).toHaveLength(0);
  });

  it('gives 404 and writes nothing for the Collection of another account', async () => {
    const { app, addCollection, store } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(confirm(collection))
      .set('Cookie', B)
      .send({ content: file(block('Hijack')) });
    expect(response.status).toBe(404);
    expect(store).toHaveLength(0);
  });

  it('refuses a file over the limits and writes nothing', async () => {
    const { app, addCollection, store } = setup();
    const collection = addCollection('owner-a');
    const blocks = Array.from(
      { length: collectionLimits.admin.itemsPerImport + 1 },
      (_, index) => block(`Question ${index}`),
    );
    const response = await request(app)
      .post(confirm(collection))
      .set('Cookie', A)
      .send({ content: file(...blocks) });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('limit_reached');
    expect(store).toHaveLength(0);
  });

  it('refuses a file that is not text', async () => {
    const { app, addCollection } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(confirm(collection))
      .set('Cookie', A)
      .send({ content: ['x'] });
    expect(response.status).toBe(400);
  });
});

describe('write limit', () => {
  it('answers 429 after too many imports by one account', async () => {
    const { app, addCollection } = setup(
      createCollectionsLimiter({ limit: 1, windowMs: 60_000 }),
    );
    const collection = addCollection('owner-a');
    const send = () =>
      request(app)
        .post(preview(collection))
        .set('Cookie', A)
        .send({ content: file(block('Q')) });
    expect((await send()).status).toBe(200);
    const limited = await send();
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('too_many_requests');
  });
});

const cleaned = {
  content: 'lang: en\n\n## What is hoisting?\nAn answer',
  itemCount: 1,
  droppedCount: 0,
};

function fakeCleaner() {
  const calls: string[] = [];
  const cleaner: ImportCleaner = {
    clean: (content) => {
      calls.push(content);
      return Promise.resolve(cleaned);
    },
  };
  return { calls, cleaner };
}

describe('POST /api/collections/:id/import/clean', () => {
  const messy = '1. **What is hoisting?**\nAnswer: An answer';

  it('returns the cleaned text and writes nothing', async () => {
    const { calls, cleaner } = fakeCleaner();
    const { app, store, addCollection } = setup(undefined, { cleaner });
    const collection = addCollection('owner-a');

    const response = await request(app)
      .post(cleanPath(collection))
      .set('Cookie', A)
      .send({ content: messy });

    expect(response.status).toBe(200);
    expect(response.body).toEqual(cleaned);
    expect(calls).toEqual([messy]);
    expect(store).toHaveLength(0);
  });

  it('answers 503 ai_unavailable when AI is not configured', async () => {
    const { app, addCollection } = setup();
    const collection = addCollection('owner-a');

    const response = await request(app)
      .post(cleanPath(collection))
      .set('Cookie', A)
      .send({ content: messy });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('ai_unavailable');
  });

  it('gives 404 for the Collection of another account without calling AI', async () => {
    const { calls, cleaner } = fakeCleaner();
    const { app, addCollection } = setup(undefined, { cleaner });
    const collection = addCollection('owner-a');

    const response = await request(app)
      .post(cleanPath(collection))
      .set('Cookie', B)
      .send({ content: messy });

    expect(response.status).toBe(404);
    expect(calls).toHaveLength(0);
  });

  it('gives 400 for text that does not look like questions without calling AI', async () => {
    const { calls, cleaner } = fakeCleaner();
    const { app, addCollection } = setup(undefined, { cleaner });
    const collection = addCollection('owner-a');

    const response = await request(app)
      .post(cleanPath(collection))
      .set('Cookie', A)
      .send({ content: 'sdfdsfewefwf' });

    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('gives 400 for text over 30000 characters without calling AI', async () => {
    const { calls, cleaner } = fakeCleaner();
    const { app, addCollection } = setup(undefined, { cleaner });
    const collection = addCollection('owner-a');

    const response = await request(app)
      .post(cleanPath(collection))
      .set('Cookie', A)
      .send({ content: 'a'.repeat(30_001) });

    expect(response.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

describe('AI limits', () => {
  const window = { windowMs: 60_000 };

  function limitedSetup(aiLimiters: ImportRouterOptions['aiLimiters']) {
    const { calls, cleaner } = fakeCleaner();
    const { app, addCollection } = setup(undefined, { cleaner, aiLimiters });
    const ids = { A: addCollection('owner-a'), B: addCollection('owner-b') };
    const send = (cookie: typeof A | typeof B) =>
      request(app)
        .post(cleanPath(cookie === A ? ids.A : ids.B))
        .set('Cookie', cookie)
        .send({ content: 'What is hoisting?\nAn answer' });
    return { calls, send };
  }

  it('answers 429 after too many AI fixes by one account', async () => {
    const { calls, send } = limitedSetup(
      createAiCleanLimiters(100, { limit: 1, ...window }),
    );

    expect((await send(A)).status).toBe(200);
    const limited = await send(A);
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('too_many_requests');
    expect((await send(B)).status).toBe(200);
    expect(calls).toHaveLength(2);
  });

  it('answers 429 when all accounts together pass the limit per minute', async () => {
    const { calls, send } = limitedSetup(
      createAiCleanLimiters(
        100,
        { limit: 10, ...window },
        { limit: 1, ...window },
      ),
    );

    expect((await send(A)).status).toBe(200);
    const limited = await send(B);
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('too_many_requests');
    expect(calls).toHaveLength(1);
  });

  it('answers 503 ai_daily_limit_reached when the daily limit is used up', async () => {
    const { calls, send } = limitedSetup(createAiCleanLimiters(1));

    expect((await send(A)).status).toBe(200);
    const limited = await send(B);
    expect(limited.status).toBe(503);
    expect(limited.body.error.code).toBe('ai_daily_limit_reached');
    expect(calls).toHaveLength(1);
  });
});
