import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../server.ts';
import type { TopicRow, TopicsRepository } from './repository.ts';
import { createTopicsRouter } from './router.ts';
import { createTopicsService } from './service.ts';

const javascript: TopicRow = {
  slug: 'javascript',
  nameUk: 'JavaScript',
  nameEn: 'JavaScript',
  descriptionUk: 'Мова та середовище виконання',
  descriptionEn: 'Language and runtime',
  quizEnabled: true,
  questionCount: 12,
};

const security: TopicRow = {
  slug: 'http-web-security',
  nameUk: 'HTTP та безпека',
  nameEn: 'HTTP and security',
  descriptionUk: '',
  descriptionEn: '',
  quizEnabled: false,
  questionCount: 0,
};

function appWith(listTopics: TopicsRepository['listTopics']) {
  const service = createTopicsService({ repository: { listTopics } });
  return createApp({ topicsRouter: createTopicsRouter({ service }) });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GET /api/topics', () => {
  it('gives a Guest every Topic with both languages, in the stored order', async () => {
    const response = await request(appWith(() => Promise.resolve([javascript, security]))).get('/api/topics');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      topics: [
        {
          slug: 'javascript',
          name: { uk: 'JavaScript', en: 'JavaScript' },
          description: { uk: 'Мова та середовище виконання', en: 'Language and runtime' },
          quizEnabled: true,
          questionCount: 12,
        },
        {
          slug: 'http-web-security',
          name: { uk: 'HTTP та безпека', en: 'HTTP and security' },
          description: { uk: '', en: '' },
          quizEnabled: false,
          questionCount: 0,
        },
      ],
    });
  });

  it('gives an empty list when there are no Topics', async () => {
    const response = await request(appWith(() => Promise.resolve([]))).get('/api/topics');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ topics: [] });
  });

  it('answers 500 internal_error without details when reading the Topics fails', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const response = await request(appWith(() => Promise.reject(new Error('connection lost')))).get('/api/topics');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: { code: 'internal_error', message: 'Internal server error' } });
    expect(log).toHaveBeenCalled();
  });

  it('does not exist when the app has no database', async () => {
    const response = await request(createApp()).get('/api/topics');

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('not_found');
  });
});
