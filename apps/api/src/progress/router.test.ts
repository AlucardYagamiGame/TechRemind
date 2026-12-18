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

function appWith({ exists = true }: { exists?: boolean } = {}) {
  const repository = {
    canSaveProgress: vi.fn(() => Promise.resolve(exists)),
    saveStatus: vi.fn(() => Promise.resolve()),
  } satisfies ProgressRepository;
  const service = createProgressService({ repository, now: () => now });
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
