import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import type { AuthService } from '../auth/service.ts';
import { createOptionalUser } from '../http/authentication-middleware.ts';
import { createApp } from '../server.ts';
import type { AdminRepository } from './repository.ts';
import { createAdminRouter } from './router.ts';
import { createAdminService } from './service.ts';

const path = '/api/admin/stats';

const findSessionUser: AuthService['findSessionUser'] = (token) =>
  Promise.resolve(
    token === 'admin' || token === 'user'
      ? {
          user: { email: 'a@example.com', role: token, avatarUrl: null },
          userId: 'id-1',
          extended: false,
        }
      : undefined,
  );

function appWith(testUserEmail?: string) {
  const repository = {
    countUsers: vi.fn(() => Promise.resolve(2)),
    listTopicPopularity: vi.fn(() =>
      Promise.resolve([
        { slug: 'react', nameUk: 'Реакт', nameEn: 'React', userCount: 2 },
        { slug: 'sql', nameUk: 'SQL', nameEn: 'SQL', userCount: 0 },
      ]),
    ),
  } satisfies AdminRepository;
  const adminRouter = createAdminRouter({
    service: createAdminService({ repository, testUserEmail }),
    optionalUser: createOptionalUser({
      service: { findSessionUser },
      isProduction: false,
    }),
  });
  return { app: createApp({ adminRouter }), repository };
}

describe('GET /api/admin/stats', () => {
  it.each([
    ['a Guest', '', 401, 'unauthorized'],
    ['a User', 'auth=user', 403, 'forbidden'],
  ])('refuses %s', async (_who, cookie, status, code) => {
    const { app, repository } = appWith();

    const response = await request(app).get(path).set('Cookie', cookie);

    expect(response.status).toBe(status);
    expect(response.body.error.code).toBe(code);
    expect(repository.countUsers).not.toHaveBeenCalled();
  });

  it('gives an Admin the totals and leaves out the test user', async () => {
    const { app, repository } = appWith(' Test@Example.com ');

    const response = await request(app).get(path).set('Cookie', 'auth=admin');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      totalUsers: 2,
      topics: [
        { slug: 'react', name: { uk: 'Реакт', en: 'React' }, userCount: 2 },
        { slug: 'sql', name: { uk: 'SQL', en: 'SQL' }, userCount: 0 },
      ],
    });
    expect(repository.countUsers).toHaveBeenCalledWith('test@example.com');
    expect(repository.listTopicPopularity).toHaveBeenCalledWith(
      'test@example.com',
    );
  });
});
