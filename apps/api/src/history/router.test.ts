import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createApp } from '../server.ts';
import type { HistoryRepository } from './repository.ts';
import { createHistoryRouter } from './router.ts';
import { createHistoryService } from './service.ts';

const now = new Date('2026-12-03T12:00:00.000Z');
const path = '/api/training-sessions';
const entryId = '3f1c2a9e-8b4d-4c6f-9a2e-1d5b7c8e9f01';
const topic = {
  id: 'topic-1',
  slug: 'react',
  nameUk: 'React',
  nameEn: 'React',
};

const collectionId = '7b0f6c1e-2d3a-4f5b-8c9d-0e1f2a3b4c5d';
const collection = { id: collectionId, title: 'My notes' };

const body = {
  mode: 'quiz',
  topicSlugs: ['react', 'react'],
  knownCount: 2,
  unknownCount: 1,
  forReviewCount: 0,
  skippedCount: 1,
};

const findSessionUser: AuthService['findSessionUser'] = (token) =>
  Promise.resolve(
    token === 'valid'
      ? {
          user: { email: 'a@example.com', role: 'user', avatarUrl: null },
          userId: 'user-1',
          extended: false,
        }
      : undefined,
  );

function appWith({ known = true, deleted = true } = {}) {
  const record = {
    ...body,
    id: entryId,
    userId: 'user-1',
    topicIds: ['topic-1'],
    collectionIds: [collectionId],
    finishedAt: now,
  };
  const repository = {
    findTopicsBySlugs: vi.fn(() => Promise.resolve(known ? [topic] : [])),
    findTopicsByIds: vi.fn(() => Promise.resolve([topic])),
    findCollections: vi.fn(() => Promise.resolve([collection])),
    insert: vi.fn(() => Promise.resolve()),
    list: vi.fn(() =>
      Promise.resolve([record as typeof record & { mode: 'quiz' }]),
    ),
    deleteOlderThan: vi.fn(() => Promise.resolve()),
    deleteAll: vi.fn(() => Promise.resolve()),
    deleteOne: vi.fn(() => Promise.resolve(deleted)),
  } satisfies HistoryRepository;
  const service = createHistoryService({ repository, now: () => now });
  const optionalUser = createOptionalUser({
    service: { findSessionUser },
    isProduction: false,
  });
  return {
    app: createApp({
      historyRouter: createHistoryRouter({ service, optionalUser }),
    }),
    repository,
  };
}

const monthAgo = new Date('2026-11-03T12:00:00.000Z');

describe('training sessions', () => {
  it.each(['post', 'get', 'delete'] as const)(
    'refuses a Guest (%s)',
    async (method) => {
      const { app, repository } = appWith();

      const response = await request(app)[method](path).send(body);

      expect(response.status).toBe(401);
      expect(repository.insert).not.toHaveBeenCalled();
      expect(repository.deleteAll).not.toHaveBeenCalled();
    },
  );

  it('saves a finished Session with each Topic once and drops old ones', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .post(path)
      .set('Cookie', 'auth=valid')
      .send(body);

    expect(response.status).toBe(204);
    expect(repository.findTopicsBySlugs).toHaveBeenCalledWith(['react']);
    expect(repository.deleteOlderThan).toHaveBeenCalledWith('user-1', monthAgo);
    expect(repository.insert).toHaveBeenCalledWith({
      mode: 'quiz',
      knownCount: 2,
      unknownCount: 1,
      forReviewCount: 0,
      skippedCount: 1,
      userId: 'user-1',
      topicIds: ['topic-1'],
      collectionIds: [],
      finishedAt: now,
    });
  });

  it('saves a Session of My topics only and lists the Collection title', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .post(path)
      .set('Cookie', 'auth=valid')
      .send({ ...body, topicSlugs: [], collectionIds: [collectionId] });

    expect(response.status).toBe(204);
    expect(repository.findCollections).toHaveBeenCalledWith('user-1', [
      collectionId,
    ]);
    expect(repository.insert).toHaveBeenCalledWith(
      expect.objectContaining({ topicIds: [], collectionIds: [collectionId] }),
    );
  });

  it.each([
    ['a negative count', { knownCount: -1 }],
    ['no Topics', { topicSlugs: [] }],
    ['an unknown mode', { mode: 'exam' }],
    [
      'no Questions at all',
      { knownCount: 0, unknownCount: 0, skippedCount: 0 },
    ],
  ])('rejects %s', async (_name, change) => {
    const { app, repository } = appWith();

    const response = await request(app)
      .post(path)
      .set('Cookie', 'auth=valid')
      .send({ ...body, ...change });

    expect(response.status).toBe(400);
    expect(repository.insert).not.toHaveBeenCalled();
  });

  it('answers 404 for a Topic that does not exist', async () => {
    const { app, repository } = appWith({ known: false });

    const response = await request(app)
      .post(path)
      .set('Cookie', 'auth=valid')
      .send(body);

    expect(response.status).toBe(404);
    expect(repository.insert).not.toHaveBeenCalled();
  });

  it('lists the Sessions of the last 30 days with Topic names', async () => {
    const { app, repository } = appWith();

    const response = await request(app).get(path).set('Cookie', 'auth=valid');

    expect(response.status).toBe(200);
    expect(repository.deleteOlderThan).toHaveBeenCalledWith('user-1', monthAgo);
    expect(response.body.sessions).toEqual([
      {
        id: entryId,
        mode: 'quiz',
        topics: [{ slug: 'react', name: { uk: 'React', en: 'React' } }],
        collections: [collection],
        knownCount: 2,
        unknownCount: 1,
        forReviewCount: 0,
        skippedCount: 1,
        finishedAt: now.toISOString(),
      },
    ]);
  });

  it('clears the whole history of the User', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .delete(path)
      .set('Cookie', 'auth=valid');

    expect(response.status).toBe(204);
    expect(repository.deleteAll).toHaveBeenCalledWith('user-1');
  });

  it.each([
    [true, 204],
    [false, 404],
  ])('deletes one Session of the User (found: %s)', async (deleted, status) => {
    const { app, repository } = appWith({ deleted });

    const response = await request(app)
      .delete(`${path}/${entryId}`)
      .set('Cookie', 'auth=valid');

    expect(response.status).toBe(status);
    expect(repository.deleteOne).toHaveBeenCalledWith('user-1', entryId);
  });
});
