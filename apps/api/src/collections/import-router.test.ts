import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { AuthService } from '../auth/service.ts';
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
