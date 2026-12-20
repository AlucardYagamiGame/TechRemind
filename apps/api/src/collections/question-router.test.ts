import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import { collectionLimits } from '../config/collection-limits.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createCollectionsLimiter } from '../http/rate-limit.ts';
import { createApp } from '../server.ts';
import { createQuestionsRouter } from './question-router.ts';
import type {
  QuestionContent,
  QuestionRow,
  QuestionsRepository,
} from './question-repository.ts';
import { createQuestionsService } from './question-service.ts';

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

function setup(limiter = createCollectionsLimiter()) {
  const owners = new Map<string, string>();
  const store = new Map<string, Stored>();
  const calls = { count: 0 };
  const inCollection = (ownerId: string, collectionId: string) =>
    [...store.values()].filter(
      (row) => row.ownerId === ownerId && row.collectionId === collectionId,
    );
  const toRow = (content: QuestionContent, order: number): QuestionRow => ({
    id: randomUUID(),
    ...content,
    sortOrder: order,
    createdAt: new Date(),
  });

  const questions: QuestionsRepository = {
    listInCollection: (ownerId, collectionId) => {
      calls.count += 1;
      return Promise.resolve(inCollection(ownerId, collectionId));
    },
    findInCollection: (ownerId, collectionId, id) => {
      const row = store.get(id);
      return Promise.resolve(
        row?.ownerId === ownerId && row.collectionId === collectionId
          ? row
          : null,
      );
    },
    listPromptsByOwner: (ownerId) =>
      Promise.resolve(
        [...store.values()].filter((row) => row.ownerId === ownerId),
      ),
    insertMany: (ownerId, collectionId, items, max) => {
      calls.count += 1;
      if (owners.get(collectionId) !== ownerId)
        return Promise.resolve({ status: 'not_found' });
      const existing = inCollection(ownerId, collectionId);
      if (existing.length + items.length > max)
        return Promise.resolve({ status: 'limit_reached' });
      const created = items.map((item, index) => {
        const row = {
          ...toRow(item, existing.length + index),
          ownerId,
          collectionId,
        };
        store.set(row.id, row);
        return row;
      });
      return Promise.resolve({ status: 'ok', questions: created });
    },
    update: (ownerId, collectionId, id, content) => {
      const row = store.get(id);
      if (row?.ownerId !== ownerId || row.collectionId !== collectionId)
        return Promise.resolve(null);
      Object.assign(row, content);
      return Promise.resolve(row);
    },
    fillTranslations: () => Promise.resolve(0),
    delete: (ownerId, collectionId, id) => {
      const row = store.get(id);
      if (row?.ownerId !== ownerId || row.collectionId !== collectionId)
        return Promise.resolve(false);
      store.delete(id);
      return Promise.resolve(true);
    },
  };

  const questionsRouter = createQuestionsRouter({
    service: createQuestionsService({
      collections: {
        findByOwner: (ownerId, id) =>
          Promise.resolve(
            owners.get(id) === ownerId
              ? { id, title: 't', createdAt: new Date(), updatedAt: new Date() }
              : null,
          ),
      },
      questions,
    }),
    optionalUser: createOptionalUser({
      service: { findSessionUser },
      isProduction: false,
    }),
    limiter,
  });

  const addCollection = (ownerId: string) => {
    const id = randomUUID();
    owners.set(id, ownerId);
    return id;
  };
  const addQuestion = (
    ownerId: string,
    collectionId: string,
    promptEn: string,
    promptUk = '',
  ) => {
    const row = {
      ...toRow(
        {
          promptUk,
          promptEn,
          answerUk: promptUk ? 'відповідь' : '',
          answerEn: 'answer',
          explanationUk: null,
          explanationEn: null,
        },
        store.size,
      ),
      ownerId,
      collectionId,
    };
    store.set(row.id, row);
    return row;
  };

  return {
    app: createApp({ questionsRouter }),
    store,
    calls,
    addCollection,
    addQuestion,
  };
}

const A = 'auth=admin-a';
const B = 'auth=admin-b';
const ID = randomUUID();
const empty = { uk: '', en: '' };
const english = (prompt: string, answer = 'An answer') => ({
  prompt: { uk: '', en: prompt },
  answer: { uk: '', en: answer },
});
const url = (collectionId: string, questionId = '') =>
  `/api/collections/${collectionId}/questions${questionId ? `/${questionId}` : ''}`;

describe('access', () => {
  const endpoints = [
    ['get', url(ID)],
    ['post', url(ID)],
    ['put', url(ID, ID)],
    ['delete', url(ID, ID)],
  ] as const;

  it.each(endpoints)('refuses a Guest on %s %s', async (method, path) => {
    const { app, calls } = setup();
    const response = await request(app)[method](path).send(english('Q'));
    expect(response.status).toBe(401);
    expect(calls.count).toBe(0);
  });

  it.each(endpoints)('refuses a User on %s %s', async (method, path) => {
    const { app, calls } = setup();
    const pending = request(app)[method](path);
    const response = await pending
      .set('Cookie', 'auth=user')
      .send(english('Q'));
    expect(response.status).toBe(403);
    expect(calls.count).toBe(0);
  });
});

describe('GET /api/collections/:id/questions', () => {
  it('lists the Questions of an own Collection with both languages', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    addQuestion(
      'owner-a',
      collection,
      'What is a closure?',
      'Що таке замикання?',
    );

    const response = await request(app).get(url(collection)).set('Cookie', A);

    expect(response.status).toBe(200);
    expect(response.body.questions).toEqual([
      {
        id: expect.any(String),
        prompt: { uk: 'Що таке замикання?', en: 'What is a closure?' },
        answer: { uk: 'відповідь', en: 'answer' },
        explanation: empty,
      },
    ]);
  });

  it('gives 404 for the Collection of another account', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    addQuestion('owner-a', collection, 'Secret question');

    const response = await request(app).get(url(collection)).set('Cookie', B);

    expect(response.status).toBe(404);
    expect(JSON.stringify(response.body)).not.toContain('Secret');
  });

  it('gives 400 for an id that is not a uuid', async () => {
    const { app } = setup();
    const response = await request(app)
      .get('/api/collections/nope/questions')
      .set('Cookie', A);
    expect(response.status).toBe(400);
  });
});

describe('POST /api/collections/:id/questions', () => {
  it('adds a Question with one language and stores the other as empty', async () => {
    const { app, addCollection, store } = setup();
    const collection = addCollection('owner-a');

    const response = await request(app)
      .post(url(collection))
      .set('Cookie', A)
      .send({
        ...english('  What is a closure? '),
        explanation: { uk: '', en: 'Scope' },
      });

    expect(response.status).toBe(201);
    expect(response.body.question).toEqual({
      id: expect.any(String),
      prompt: { uk: '', en: 'What is a closure?' },
      answer: { uk: '', en: 'An answer' },
      explanation: { uk: '', en: 'Scope' },
    });
    const [row] = [...store.values()];
    expect(row).toMatchObject({
      ownerId: 'owner-a',
      collectionId: collection,
      promptUk: '',
      explanationUk: null,
      explanationEn: 'Scope',
    });
  });

  it('adds a Question with both languages', async () => {
    const { app, addCollection } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(url(collection))
      .set('Cookie', A)
      .send({
        prompt: { uk: 'Питання', en: 'Question' },
        answer: { uk: 'Відповідь', en: 'Answer' },
      });
    expect(response.status).toBe(201);
    expect(response.body.question.prompt).toEqual({
      uk: 'Питання',
      en: 'Question',
    });
  });

  it.each([
    ['no body', undefined],
    ['no language at all', { prompt: empty, answer: empty }],
    [
      'a prompt without an answer',
      { prompt: { uk: '', en: 'Q' }, answer: empty },
    ],
    [
      'an answer without a prompt',
      { prompt: empty, answer: { uk: '', en: 'A' } },
    ],
    [
      'an explanation in a language without a prompt',
      { ...english('Q'), explanation: { uk: 'Пояснення', en: '' } },
    ],
    ['a prompt over 5000 characters', english('a'.repeat(5001))],
    ['an owner id', { ...english('Q'), ownerId: 'owner-b' }],
    ['a collection id', { ...english('Q'), collectionId: ID }],
    ['a field that is not text', { prompt: { uk: '', en: 5 }, answer: empty }],
  ])('refuses %s', async (_name, body) => {
    const { app, addCollection, calls } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(url(collection))
      .set('Cookie', A)
      .send(body);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(calls.count).toBe(0);
  });

  it('accepts a prompt of exactly 5000 characters', async () => {
    const { app, addCollection } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(url(collection))
      .set('Cookie', A)
      .send(english('a'.repeat(5000)));
    expect(response.status).toBe(201);
  });

  it('gives 404 and adds nothing to the Collection of another account', async () => {
    const { app, addCollection, store } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app)
      .post(url(collection))
      .set('Cookie', B)
      .send(english('Hijack'));
    expect(response.status).toBe(404);
    expect(store.size).toBe(0);
  });

  it('refuses an exact duplicate in any Collection of the same owner', async () => {
    const { app, addCollection, addQuestion, store } = setup();
    const first = addCollection('owner-a');
    const second = addCollection('owner-a');
    const existing = addQuestion('owner-a', first, 'What is a closure?');

    const response = await request(app)
      .post(url(second))
      .set('Cookie', A)
      .send(english('  WHAT is a   closure?? '));

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('duplicate_question');
    expect(response.body.error.fields).toEqual({ questionId: existing.id });
    expect(store.size).toBe(1);
  });

  it('finds a duplicate by the Ukrainian prompt too', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    addQuestion('owner-a', collection, 'Closure', 'Замикання');
    const response = await request(app)
      .post(url(collection))
      .set('Cookie', A)
      .send({
        prompt: { uk: 'замикання', en: '' },
        answer: { uk: 'Відповідь', en: '' },
      });
    expect(response.status).toBe(409);
  });

  it('does not treat a Question of another account as a duplicate', async () => {
    const { app, addCollection, addQuestion } = setup();
    const theirs = addCollection('owner-a');
    addQuestion('owner-a', theirs, 'What is a closure?');
    const mine = addCollection('owner-b');

    const response = await request(app)
      .post(url(mine))
      .set('Cookie', B)
      .send(english('What is a closure?'));

    expect(response.status).toBe(201);
  });

  it('refuses a Question over the Admin limit', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    for (let i = 0; i < collectionLimits.admin.questionsPerCollection; i += 1)
      addQuestion('owner-a', collection, `Question ${i}`);

    const response = await request(app)
      .post(url(collection))
      .set('Cookie', A)
      .send(english('One more'));

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('limit_reached');
  });
});

describe('PUT /api/collections/:id/questions/:questionId', () => {
  it('edits a Question of the caller', async () => {
    const { app, addCollection, addQuestion, store } = setup();
    const collection = addCollection('owner-a');
    const row = addQuestion('owner-a', collection, 'Old');

    const response = await request(app)
      .put(url(collection, row.id))
      .set('Cookie', A)
      .send(english('New question', 'New answer'));

    expect(response.status).toBe(200);
    expect(response.body.question).toMatchObject({
      id: row.id,
      prompt: { en: 'New question' },
    });
    expect(store.get(row.id)?.promptEn).toBe('New question');
  });

  it('allows saving a Question with its own prompt unchanged', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    const row = addQuestion('owner-a', collection, 'Same prompt');
    const response = await request(app)
      .put(url(collection, row.id))
      .set('Cookie', A)
      .send(english('Same prompt', 'Better answer'));
    expect(response.status).toBe(200);
  });

  it('refuses a prompt that another Question of the caller already has', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    addQuestion('owner-a', collection, 'First');
    const second = addQuestion('owner-a', collection, 'Second');
    const response = await request(app)
      .put(url(collection, second.id))
      .set('Cookie', A)
      .send(english('first'));
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('duplicate_question');
  });

  it('gives 404 and changes nothing for a Question of another account', async () => {
    const { app, addCollection, addQuestion, store } = setup();
    const collection = addCollection('owner-a');
    const row = addQuestion('owner-a', collection, 'Original');
    const response = await request(app)
      .put(url(collection, row.id))
      .set('Cookie', B)
      .send(english('Hijacked'));
    expect(response.status).toBe(404);
    expect(store.get(row.id)?.promptEn).toBe('Original');
  });

  it('gives 404 when the Question is not in this Collection', async () => {
    const { app, addCollection, addQuestion, store } = setup();
    const first = addCollection('owner-a');
    const other = addCollection('owner-a');
    const row = addQuestion('owner-a', first, 'Original');
    const response = await request(app)
      .put(url(other, row.id))
      .set('Cookie', A)
      .send(english('Moved'));
    expect(response.status).toBe(404);
    expect(store.get(row.id)?.promptEn).toBe('Original');
  });

  it('refuses an invalid body and ids that are not uuids', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    const row = addQuestion('owner-a', collection, 'Old');
    const body = await request(app)
      .put(url(collection, row.id))
      .set('Cookie', A)
      .send({ prompt: empty, answer: empty });
    expect(body.status).toBe(400);
    const id = await request(app)
      .put(`${url(collection)}/1`)
      .set('Cookie', A)
      .send(english('Q'));
    expect(id.status).toBe(400);
  });
});

describe('DELETE /api/collections/:id/questions/:questionId', () => {
  it('deletes a Question of the caller', async () => {
    const { app, addCollection, addQuestion, store } = setup();
    const collection = addCollection('owner-a');
    const row = addQuestion('owner-a', collection, 'Q');
    const response = await request(app)
      .delete(url(collection, row.id))
      .set('Cookie', A);
    expect(response.status).toBe(204);
    expect(store.size).toBe(0);
  });

  it('gives 404 and deletes nothing for another account or another Collection', async () => {
    const { app, addCollection, addQuestion, store } = setup();
    const collection = addCollection('owner-a');
    const other = addCollection('owner-a');
    const row = addQuestion('owner-a', collection, 'Q');

    const foreign = await request(app)
      .delete(url(collection, row.id))
      .set('Cookie', B);
    const wrongCollection = await request(app)
      .delete(url(other, row.id))
      .set('Cookie', A);

    expect(foreign.status).toBe(404);
    expect(wrongCollection.status).toBe(404);
    expect(store.size).toBe(1);
  });
});

describe('write limit', () => {
  it('answers 429 after too many writes by one account', async () => {
    const { app, addCollection } = setup(
      createCollectionsLimiter({ limit: 1, windowMs: 60_000 }),
    );
    const collection = addCollection('owner-a');
    const post = (title: string) =>
      request(app).post(url(collection)).set('Cookie', A).send(english(title));

    expect((await post('One')).status).toBe(201);
    const limited = await post('Two');
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('too_many_requests');
  });
});
