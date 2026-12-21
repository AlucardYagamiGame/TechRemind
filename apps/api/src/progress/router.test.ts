import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createApp } from '../server.ts';
import type { ProgressRepository } from './repository.ts';
import { createProgressRouter } from './router.ts';
import { createProgressService } from './service.ts';

const now = new Date('2026-12-02T12:00:00.000Z');
const questionId = '3f1c2a9e-8b4d-4c6f-9a2e-1d5b7c8e9f01';
const path = `/api/progress/${questionId}`;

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

const ttls = { knowledgeTtlDays: 14, reviewTtlDays: 30 };
const topicId = 'topic-1';
const daysAgo = (days: number) =>
  new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

function appWith({ exists = true }: { exists?: boolean } = {}) {
  const repository = {
    canSaveProgress: vi.fn(() => Promise.resolve(exists)),
    saveStatus: vi.fn(() => Promise.resolve()),
    listActivityDays: vi.fn(() =>
      Promise.resolve([
        { day: '2026-12-01', answerCount: 4 },
        { day: '2026-12-02', answerCount: 2 },
      ]),
    ),
    listActivityTopics: vi.fn(() =>
      Promise.resolve([
        { id: topicId, nameUk: 'React', nameEn: 'React', questionCount: 4 },
        { id: 'topic-2', nameUk: 'SQL', nameEn: 'SQL', questionCount: 3 },
      ]),
    ),
    listActivityProgress: vi.fn(() =>
      Promise.resolve([
        { topicId, status: 'known' as const, statusUpdatedAt: daysAgo(13.5) },
        { topicId, status: 'known' as const, statusUpdatedAt: daysAgo(10) },
        { topicId, status: 'unknown' as const, statusUpdatedAt: daysAgo(2) },
      ]),
    ),
  } satisfies ProgressRepository;
  const service = createProgressService({
    repository,
    ttls,
    now: () => now,
  });
  const optionalUser = createOptionalUser({
    service: { findSessionUser },
    isProduction: false,
  });
  return {
    app: createApp({
      progressRouter: createProgressRouter({ service, optionalUser }),
    }),
    repository,
  };
}

describe('GET /api/progress/activity', () => {
  it('returns the answers per day and what fades, only for topics with progress', async () => {
    const { app } = appWith();

    const response = await request(app)
      .get('/api/progress/activity')
      .set('Cookie', 'auth=valid');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      days: [
        { date: '2026-12-01', count: 4 },
        { date: '2026-12-02', count: 2 },
      ],
      topics: [
        {
          id: topicId,
          name: { uk: 'React', en: 'React' },
          known: 2,
          total: 4,
          fadesToday: 1,
          fadesNext7: 2,
          practisedDaysAgo: 2,
        },
      ],
      practisedToday: true,
    });
  });

  it('refuses a Guest', async () => {
    const { app } = appWith();

    const response = await request(app).get('/api/progress/activity');

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('unauthorized');
  });
});

describe('PUT /api/progress/:questionId', () => {
  it.each(['known', 'unknown', 'for_review'])(
    'saves the status %s with the current date',
    async (status) => {
      const { app, repository } = appWith();

      const response = await request(app)
        .put(path)
        .set('Cookie', 'auth=valid')
        .send({ status });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        questionId,
        status,
        statusUpdatedAt: '2026-12-02T12:00:00.000Z',
      });
      expect(repository.canSaveProgress).toHaveBeenCalledWith(
        'user-1',
        questionId,
      );
      expect(repository.saveStatus).toHaveBeenCalledWith({
        userId: 'user-1',
        questionId,
        status,
        statusUpdatedAt: now,
      });
    },
  );

  it.each([
    ['a Guest', undefined],
    ['a cookie that is not valid', 'auth=stale'],
  ])('refuses %s', async (_name, cookie) => {
    const { app, repository } = appWith();

    const response = await request(app)
      .put(path)
      .set('Cookie', cookie ?? '')
      .send({ status: 'known' });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('unauthorized');
    expect(repository.saveStatus).not.toHaveBeenCalled();
  });

  it.each([
    ['a skipped answer', { status: 'skipped' }],
    ['the New status', { status: 'new' }],
    ['no status', {}],
  ])('rejects %s', async (_name, body) => {
    const { app, repository } = appWith();

    const response = await request(app)
      .put(path)
      .set('Cookie', 'auth=valid')
      .send(body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(response.body.error.fields).toHaveProperty('status');
    expect(repository.saveStatus).not.toHaveBeenCalled();
  });

  it('rejects an id that is not a uuid', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .put('/api/progress/closures')
      .set('Cookie', 'auth=valid')
      .send({ status: 'known' });

    expect(response.status).toBe(400);
    expect(response.body.error).toMatchObject({
      code: 'validation_error',
      fields: { questionId: 'invalid_format' },
    });
    expect(repository.canSaveProgress).not.toHaveBeenCalled();
  });

  it('answers not_found for a Question that is unknown, retired or private to another account', async () => {
    const { app, repository } = appWith({ exists: false });

    const response = await request(app)
      .put(path)
      .set('Cookie', 'auth=valid')
      .send({ status: 'known' });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
    expect(repository.saveStatus).not.toHaveBeenCalled();
  });

  it('refuses another origin', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .put(path)
      .set('Cookie', 'auth=valid')
      .set('Origin', 'https://evil.example')
      .send({ status: 'known' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('forbidden_origin');
    expect(repository.saveStatus).not.toHaveBeenCalled();
  });
});
