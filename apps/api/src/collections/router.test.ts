import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import { collectionLimits } from '../config/collection-limits.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createCollectionsLimiter } from '../http/rate-limit.ts';
import { createApp } from '../server.ts';
import type { CollectionRow, CollectionsRepository } from './repository.ts';
import { createCollectionsRouter } from './router.ts';
import { createCollectionsService } from './service.ts';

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

interface Stored extends CollectionRow {
  ownerId: string;
}

function createFakeRepository() {
  const store = new Map<string, Stored>();
  const calls = { count: 0 };
  const own = (ownerId: string) =>
    [...store.values()].filter((row) => row.ownerId === ownerId);
  const takenBy = (ownerId: string, title: string, exceptId?: string) =>
    own(ownerId).some(
      (row) =>
        row.id !== exceptId && row.title.toLowerCase() === title.toLowerCase(),
    );
  const add = (ownerId: string, title: string): Stored => {
    const row = {
      id: randomUUID(),
      ownerId,
      title,
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
      updatedAt: new Date('2026-12-02T10:00:00.000Z'),
    };
    store.set(row.id, row);
    return row;
  };
  const repository: CollectionsRepository = {
    listByOwner: (ownerId) => {
      calls.count += 1;
      return Promise.resolve(
        own(ownerId).map((row) => ({
          ...row,
          questionCount: 3,
          ukCount: 3,
          enCount: 1,
        })),
      );
    },
    listProgress: (ownerId) =>
      Promise.resolve(
        own(ownerId).flatMap((row) => [
          {
            collectionId: row.id,
            status: 'known' as const,
            statusUpdatedAt: new Date('2026-12-01T12:00:00.000Z'),
          },
          {
            collectionId: row.id,
            status: 'unknown' as const,
            statusUpdatedAt: new Date('2026-12-01T12:00:00.000Z'),
          },
        ]),
      ),
    findByOwner: (ownerId, id) => {
      calls.count += 1;
      const row = store.get(id);
      return Promise.resolve(row?.ownerId === ownerId ? row : null);
    },
    countByOwner: (ownerId) => Promise.resolve(own(ownerId).length),
    create: (ownerId, title, max) => {
      calls.count += 1;
      if (own(ownerId).length >= max)
        return Promise.resolve({ status: 'limit_reached' });
      if (takenBy(ownerId, title))
        return Promise.resolve({ status: 'title_taken' });
      return Promise.resolve({ status: 'ok', collection: add(ownerId, title) });
    },
    rename: (ownerId, id, title) => {
      calls.count += 1;
      const row = store.get(id);
      if (row?.ownerId !== ownerId)
        return Promise.resolve({ status: 'not_found' });
      if (takenBy(ownerId, title, id))
        return Promise.resolve({ status: 'title_taken' });
      row.title = title;
      return Promise.resolve({ status: 'ok', collection: row });
    },
    delete: (ownerId, id) => {
      calls.count += 1;
      const row = store.get(id);
      if (row?.ownerId !== ownerId) return Promise.resolve(false);
      store.delete(id);
      return Promise.resolve(true);
    },
  };
  return { repository, store, calls, add };
}

function appWith(limiter = createCollectionsLimiter()) {
  const fake = createFakeRepository();
  const collectionsRouter = createCollectionsRouter({
    service: createCollectionsService({
      repository: fake.repository,
      ttls: { knowledgeTtlDays: 14, reviewTtlDays: 30 },
      now: () => new Date('2026-12-02T12:00:00.000Z'),
    }),
    optionalUser: createOptionalUser({
      service: { findSessionUser },
      isProduction: false,
    }),
    limiter,
  });
  return { app: createApp({ collectionsRouter }), ...fake };
}

const A = 'auth=admin-a';
const B = 'auth=admin-b';
const SOME_ID = randomUUID();

describe('access', () => {
  const endpoints = [
    ['get', '/api/collections'],
    ['post', '/api/collections'],
    ['get', `/api/collections/${SOME_ID}`],
    ['put', `/api/collections/${SOME_ID}`],
    ['delete', `/api/collections/${SOME_ID}`],
  ] as const;

  it.each(endpoints)('refuses a Guest on %s %s', async (method, path) => {
    const { app, calls } = appWith();
    const response = await request(app)[method](path).send({ title: 'x' });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('unauthorized');
    expect(calls.count).toBe(0);
  });
});

describe('GET /api/collections', () => {
  it('lists only the Collections of the caller', async () => {
    const { app, add } = appWith();
    add('owner-a', 'JS notes');
    add('owner-b', 'Secret of B');

    const response = await request(app)
      .get('/api/collections')
      .set('Cookie', A);

    expect(response.status).toBe(200);
    expect(response.body.collections).toEqual([
      {
        id: expect.any(String),
        title: 'JS notes',
        questionCount: 3,
        translated: { uk: 3, en: 1 },
        reviewedCount: 2,
        readinessPercent: 33,
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-02T10:00:00.000Z',
      },
    ]);
    expect(JSON.stringify(response.body)).not.toContain('Secret of B');
  });

  it('gives an empty list when there are none', async () => {
    const { app } = appWith();
    const response = await request(app)
      .get('/api/collections')
      .set('Cookie', A);
    expect(response.body).toEqual({ collections: [] });
  });
});

describe('POST /api/collections', () => {
  it('creates a Collection for the caller and trims the title', async () => {
    const { app, store } = appWith();

    const response = await request(app)
      .post('/api/collections')
      .set('Cookie', A)
      .send({ title: '  JS notes  ' });

    expect(response.status).toBe(201);
    expect(response.body.collection).toEqual({
      id: expect.any(String),
      title: 'JS notes',
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-02T10:00:00.000Z',
    });
    expect([...store.values()].map((row) => row.ownerId)).toEqual(['owner-a']);
  });

  it.each([
    ['no body', undefined],
    ['a missing title', {}],
    ['an empty title', { title: '' }],
    ['a blank title', { title: '   ' }],
    ['a title over 100 characters', { title: 'a'.repeat(101) }],
    ['a title that is not text', { title: 5 }],
    ['an owner id', { title: 'JS', ownerId: 'owner-b' }],
    ['another field', { title: 'JS', visibility: 'public' }],
  ])('refuses %s', async (_name, body) => {
    const { app, calls } = appWith();
    const response = await request(app)
      .post('/api/collections')
      .set('Cookie', A)
      .send(body);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(calls.count).toBe(0);
  });

  it('accepts a title of exactly 100 characters', async () => {
    const { app } = appWith();
    const response = await request(app)
      .post('/api/collections')
      .set('Cookie', A)
      .send({ title: 'a'.repeat(100) });
    expect(response.status).toBe(201);
  });

  it('refuses a title the caller already has, ignoring case', async () => {
    const { app, add } = appWith();
    add('owner-a', 'JS notes');
    const response = await request(app)
      .post('/api/collections')
      .set('Cookie', A)
      .send({ title: 'js NOTES' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('title_taken');
  });

  it('lets another account use the same title', async () => {
    const { app, add } = appWith();
    add('owner-a', 'JS notes');
    const response = await request(app)
      .post('/api/collections')
      .set('Cookie', B)
      .send({ title: 'JS notes' });
    expect(response.status).toBe(201);
  });

  it('refuses a new Collection at the Admin limit', async () => {
    const { app, add } = appWith();
    for (let i = 0; i < collectionLimits.admin.collections; i += 1)
      add('owner-a', `Collection ${i}`);
    const response = await request(app)
      .post('/api/collections')
      .set('Cookie', A)
      .send({ title: 'One more' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('limit_reached');
  });
});

describe('GET /api/collections/:id', () => {
  it('gives a Collection of the caller', async () => {
    const { app, add } = appWith();
    const row = add('owner-a', 'JS notes');
    const response = await request(app)
      .get(`/api/collections/${row.id}`)
      .set('Cookie', A);
    expect(response.status).toBe(200);
    expect(response.body.collection.title).toBe('JS notes');
  });

  it('gives 404 for a Collection of another account', async () => {
    const { app, add } = appWith();
    const row = add('owner-a', 'JS notes');
    const response = await request(app)
      .get(`/api/collections/${row.id}`)
      .set('Cookie', B);
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
    expect(JSON.stringify(response.body)).not.toContain('JS notes');
  });

  it('gives 404 for an unknown id and 400 for an id that is not a uuid', async () => {
    const { app } = appWith();
    const unknown = await request(app)
      .get(`/api/collections/${SOME_ID}`)
      .set('Cookie', A);
    expect(unknown.status).toBe(404);
    const invalid = await request(app)
      .get('/api/collections/not-an-id')
      .set('Cookie', A);
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('validation_error');
  });
});

describe('PUT /api/collections/:id', () => {
  it('renames a Collection of the caller', async () => {
    const { app, add, store } = appWith();
    const row = add('owner-a', 'Old');
    const response = await request(app)
      .put(`/api/collections/${row.id}`)
      .set('Cookie', A)
      .send({ title: ' New ' });
    expect(response.status).toBe(200);
    expect(response.body.collection.title).toBe('New');
    expect(store.get(row.id)?.title).toBe('New');
  });

  it('gives 404 and changes nothing for a Collection of another account', async () => {
    const { app, add, store } = appWith();
    const row = add('owner-a', 'Old');
    const response = await request(app)
      .put(`/api/collections/${row.id}`)
      .set('Cookie', B)
      .send({ title: 'Hijacked' });
    expect(response.status).toBe(404);
    expect(store.get(row.id)?.title).toBe('Old');
  });

  it('refuses a title the caller already has on another Collection', async () => {
    const { app, add } = appWith();
    add('owner-a', 'First');
    const second = add('owner-a', 'Second');
    const response = await request(app)
      .put(`/api/collections/${second.id}`)
      .set('Cookie', A)
      .send({ title: 'first' });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('title_taken');
  });

  it('allows keeping the same title in another case', async () => {
    const { app, add } = appWith();
    const row = add('owner-a', 'js notes');
    const response = await request(app)
      .put(`/api/collections/${row.id}`)
      .set('Cookie', A)
      .send({ title: 'JS notes' });
    expect(response.status).toBe(200);
  });

  it('refuses an invalid body and an id that is not a uuid', async () => {
    const { app, add } = appWith();
    const row = add('owner-a', 'Old');
    const emptyTitle = await request(app)
      .put(`/api/collections/${row.id}`)
      .set('Cookie', A)
      .send({ title: ' ' });
    expect(emptyTitle.status).toBe(400);
    const badId = await request(app)
      .put('/api/collections/1')
      .set('Cookie', A)
      .send({ title: 'x' });
    expect(badId.status).toBe(400);
  });
});

describe('DELETE /api/collections/:id', () => {
  it('deletes a Collection of the caller', async () => {
    const { app, add, store } = appWith();
    const row = add('owner-a', 'JS notes');
    const response = await request(app)
      .delete(`/api/collections/${row.id}`)
      .set('Cookie', A);
    expect(response.status).toBe(204);
    expect(store.has(row.id)).toBe(false);
  });

  it('gives 404 and deletes nothing for a Collection of another account', async () => {
    const { app, add, store } = appWith();
    const row = add('owner-a', 'JS notes');
    const response = await request(app)
      .delete(`/api/collections/${row.id}`)
      .set('Cookie', B);
    expect(response.status).toBe(404);
    expect(store.has(row.id)).toBe(true);
  });

  it('gives 404 when it is already deleted', async () => {
    const { app, add } = appWith();
    const row = add('owner-a', 'JS notes');
    await request(app).delete(`/api/collections/${row.id}`).set('Cookie', A);
    const again = await request(app)
      .delete(`/api/collections/${row.id}`)
      .set('Cookie', A);
    expect(again.status).toBe(404);
  });
});

describe('write limit', () => {
  it('answers 429 after too many writes by one account', async () => {
    const { app } = appWith(
      createCollectionsLimiter({ limit: 2, windowMs: 60_000 }),
    );
    const post = (title: string, cookie: string) =>
      request(app)
        .post('/api/collections')
        .set('Cookie', cookie)
        .send({ title });

    expect((await post('One', A)).status).toBe(201);
    expect((await post('Two', A)).status).toBe(201);
    const limited = await post('Three', A);
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('too_many_requests');
    expect((await post('Other', B)).status).toBe(201);
  });

  it('does not limit reading', async () => {
    const { app } = appWith(
      createCollectionsLimiter({ limit: 1, windowMs: 60_000 }),
    );
    for (let i = 0; i < 3; i += 1) {
      const response = await request(app)
        .get('/api/collections')
        .set('Cookie', A);
      expect(response.status).toBe(200);
    }
  });
});
