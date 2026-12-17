import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createApp } from '../server.ts';
import type { QuestionRow } from './question-repository.ts';
import { createQuestionsRouter } from './question-router.ts';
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

function setup() {
  const owners = new Map<string, string>();
  const store: Stored[] = [];
  const calls = { count: 0 };

  const questionsRouter = createQuestionsRouter({
    service: createQuestionsService({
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
      },
    }),
    optionalUser: createOptionalUser({
      service: { findSessionUser },
      isProduction: false,
    }),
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
      promptEn: 'What is a closure?',
      answerUk: '',
      answerEn: 'A function with its scope.',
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
    app: createApp({ questionsRouter }),
    calls,
    addCollection,
    addQuestion,
  };
}

const A = 'auth=admin-a';
const B = 'auth=admin-b';
const url = (collectionId: string) =>
  `/api/collections/${collectionId}/questions`;

describe('GET /api/collections/:id/questions', () => {
  it('refuses a Guest', async () => {
    const { app, calls } = setup();
    const response = await request(app).get(url(randomUUID()));
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('unauthorized');
    expect(calls.count).toBe(0);
  });

  it('refuses a User', async () => {
    const { app, calls } = setup();
    const response = await request(app)
      .get(url(randomUUID()))
      .set('Cookie', 'auth=user');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('forbidden');
    expect(calls.count).toBe(0);
  });

  it('lists the Questions of an own Collection with both languages', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    addQuestion('owner-a', collection, {
      promptUk: 'Що таке замикання?',
      answerUk: 'Функція зі своєю областю.',
      explanationEn: 'Scope',
    });

    const response = await request(app).get(url(collection)).set('Cookie', A);

    expect(response.status).toBe(200);
    expect(response.body.questions).toEqual([
      {
        id: expect.any(String),
        prompt: { uk: 'Що таке замикання?', en: 'What is a closure?' },
        answer: {
          uk: 'Функція зі своєю областю.',
          en: 'A function with its scope.',
        },
        explanation: { uk: '', en: 'Scope' },
      },
    ]);
  });

  it('shows a missing language as an empty text', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    addQuestion('owner-a', collection);

    const response = await request(app).get(url(collection)).set('Cookie', A);

    expect(response.body.questions[0].prompt.uk).toBe('');
    expect(response.body.questions[0].explanation).toEqual({ uk: '', en: '' });
  });

  it('gives an empty list for a Collection without Questions', async () => {
    const { app, addCollection } = setup();
    const collection = addCollection('owner-a');
    const response = await request(app).get(url(collection)).set('Cookie', A);
    expect(response.body).toEqual({ questions: [] });
  });

  it('lists only the Questions of this Collection', async () => {
    const { app, addCollection, addQuestion } = setup();
    const first = addCollection('owner-a');
    const second = addCollection('owner-a');
    addQuestion('owner-a', first, { promptEn: 'In first' });
    addQuestion('owner-a', second, { promptEn: 'In second' });

    const response = await request(app).get(url(first)).set('Cookie', A);

    expect(response.body.questions).toHaveLength(1);
    expect(response.body.questions[0].prompt.en).toBe('In first');
  });

  it('gives 404 for the Collection of another account', async () => {
    const { app, addCollection, addQuestion } = setup();
    const collection = addCollection('owner-a');
    addQuestion('owner-a', collection, { promptEn: 'Secret question' });

    const response = await request(app).get(url(collection)).set('Cookie', B);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
    expect(JSON.stringify(response.body)).not.toContain('Secret');
  });

  it('gives 404 for an unknown Collection', async () => {
    const { app } = setup();
    const response = await request(app).get(url(randomUUID())).set('Cookie', A);
    expect(response.status).toBe(404);
  });

  it('gives 400 for an id that is not a uuid', async () => {
    const { app } = setup();
    const response = await request(app)
      .get('/api/collections/nope/questions')
      .set('Cookie', A);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
  });
});
