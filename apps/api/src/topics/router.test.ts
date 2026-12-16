import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createApp } from '../server.ts';
import type { ProgressRow, TopicRow, TopicsRepository } from './repository.ts';
import { createTopicsRouter } from './router.ts';
import { createTopicsService } from './service.ts';

const now = new Date('2026-12-02T12:00:00.000Z');
const day = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(now.getTime() - days * day);

const javascript: TopicRow = {
  id: 'topic-js',
  slug: 'javascript',
  nameUk: 'JavaScript',
  nameEn: 'JavaScript',
  descriptionUk: 'Мова та середовище виконання',
  descriptionEn: 'Language and runtime',
  quizEnabled: true,
  questionCount: 8,
};

const security: TopicRow = {
  id: 'topic-security',
  slug: 'http-web-security',
  nameUk: 'HTTP та безпека',
  nameEn: 'HTTP and security',
  descriptionUk: '',
  descriptionEn: '',
  quizEnabled: false,
  questionCount: 0,
};

const progress: ProgressRow[] = [
  { topicId: 'topic-js', status: 'known', statusUpdatedAt: daysAgo(1) },
  { topicId: 'topic-js', status: 'known', statusUpdatedAt: daysAgo(14) },
  { topicId: 'topic-js', status: 'unknown', statusUpdatedAt: daysAgo(1) },
];

const findSessionUser: AuthService['findSessionUser'] = (token) =>
  Promise.resolve(
    token === 'valid' || token === 'extended'
      ? {
          user: { email: 'a@example.com', role: 'user', avatarUrl: null },
          userId: 'user-1',
          extended: token === 'extended',
        }
      : undefined,
  );

function appWith(overrides: Partial<TopicsRepository> = {}) {
  const repository: TopicsRepository = {
    listTopics: () => Promise.resolve([javascript, security]),
    listProgress: vi.fn(() => Promise.resolve(progress)),
    ...overrides,
  };
  const service = createTopicsService({
    repository,
    ttls: { knowledgeTtlDays: 14, reviewTtlDays: 30 },
    now: () => now,
  });
  const optionalUser = createOptionalUser({
    service: { findSessionUser },
    isProduction: false,
  });
  return {
    app: createApp({
      topicsRouter: createTopicsRouter({ service, optionalUser }),
    }),
    repository,
  };
}

const guestTopics = [
  {
    slug: 'javascript',
    name: { uk: 'JavaScript', en: 'JavaScript' },
    description: {
      uk: 'Мова та середовище виконання',
      en: 'Language and runtime',
    },
    quizEnabled: true,
    questionCount: 8,
  },
  {
    slug: 'http-web-security',
    name: { uk: 'HTTP та безпека', en: 'HTTP and security' },
    description: { uk: '', en: '' },
    quizEnabled: false,
    questionCount: 0,
  },
];

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/topics', () => {
  it('gives a Guest every Topic in the stored order, without Reviewed and Readiness', async () => {
    const { app, repository } = appWith();

    const response = await request(app).get('/api/topics');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ topics: guestTopics });
    expect(repository.listProgress).not.toHaveBeenCalled();
  });

  it('adds Reviewed and Readiness for a User, with decayed answers counted as Reviewed only', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .get('/api/topics')
      .set('Cookie', 'auth=valid');

    expect(repository.listProgress).toHaveBeenCalledWith('user-1');
    expect(response.body.topics).toEqual([
      { ...guestTopics[0], reviewedCount: 3, readinessPercent: 13 },
      { ...guestTopics[1], reviewedCount: 0, readinessPercent: 0 },
    ]);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('treats an unknown or expired login cookie as a Guest', async () => {
    const { app, repository } = appWith();

    const response = await request(app)
      .get('/api/topics')
      .set('Cookie', 'auth=stale');

    expect(response.body).toEqual({ topics: guestTopics });
    expect(repository.listProgress).not.toHaveBeenCalled();
  });

  it('renews the cookie when the login was extended', async () => {
    const { app } = appWith();

    const response = await request(app)
      .get('/api/topics')
      .set('Cookie', 'auth=extended');

    expect(String(response.headers['set-cookie'])).toMatch(
      /^auth=extended;.*HttpOnly/,
    );
  });

  it('gives an empty list when there are no Topics', async () => {
    const { app } = appWith({ listTopics: () => Promise.resolve([]) });

    const response = await request(app).get('/api/topics');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ topics: [] });
  });

  it('answers 500 internal_error without details when reading fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { app } = appWith({
      listProgress: () => Promise.reject(new Error('connection lost')),
    });

    const response = await request(app)
      .get('/api/topics')
      .set('Cookie', 'auth=valid');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'internal_error', message: 'Internal server error' },
    });
    expect(log).toHaveBeenCalled();
  });

  it('does not exist when the app has no database', async () => {
    const response = await request(createApp()).get('/api/topics');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });
});
