import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cookieFrom,
  createTestEnv,
  setCookieLine,
  tokenOfCookie,
} from '../test-support/auth-env.ts';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const startTime = new Date('2026-11-29T10:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: startTime });
});

afterEach(() => {
  vi.useRealTimers();
});

const advance = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));

const email = 'user@example.com';
const password = 'correct horse';

async function loggedIn(options: Parameters<typeof createTestEnv>[0] = {}) {
  const env = createTestEnv(options);
  await env.addUser({ email, password, verified: true });

  const headers: Record<string, string> = options.isProduction
    ? { Origin: 'https://app.test', Host: 'app.test' }
    : {};
  const response = await env.post(
    '/api/auth/login',
    { email, password },
    { headers },
  );
  const cookie = cookieFrom(
    response,
    options.isProduction ? '__Host-auth' : 'auth',
  ) as string;
  return { env, cookie, response };
}

describe('GET /api/auth/me', () => {
  it('a Guest (no cookie) gets 200 { user: null }, not 401', async () => {
    const env = createTestEnv();
    const response = await env.get('/api/auth/me');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ user: null });
  });

  it('a logged-in User gets { user: { email, role } } and nothing else', async () => {
    const { env, cookie } = await loggedIn();
    const response = await env.get('/api/auth/me', { cookie });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      user: { email, role: 'user', avatarUrl: null },
    });
  });

  it('does not accept the development cookie name in production', async () => {
    const { env, cookie } = await loggedIn({ isProduction: true });
    const response = await env.get('/api/auth/me', {
      cookie: `auth=${tokenOfCookie(cookie)}`,
    });
    expect(response.body).toEqual({ user: null });
  });

  it('an expired session gives a Guest and its row is deleted', async () => {
    const { env, cookie } = await loggedIn();
    advance(30 * DAY - 1);
    expect(
      (await env.get('/api/auth/me', { cookie })).body.user,
    ).not.toBeNull();

    advance(30 * DAY + HOUR);
    const response = await env.get('/api/auth/me', { cookie });
    expect(response.body).toEqual({ user: null });
    expect(env.sessions.size).toBe(0);
  });
});

describe('POST /api/auth/logout', () => {
  it('deletes the session row, clears the cookie and answers 204', async () => {
    const { env, cookie } = await loggedIn();
    expect(env.sessions.size).toBe(1);

    const response = await env.post('/api/auth/logout', undefined, { cookie });

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(env.sessions.size).toBe(0);
    const line = setCookieLine(response, 'auth') as string;
    expect(line).toMatch(/^auth=;/);
    expect(line).toMatch(/Expires=Thu, 01 Jan 1970/);
    expect(line).toMatch(/Path=\//);
  });

  it('the cookie no longer logs in afterwards (a Guest again)', async () => {
    const { env, cookie } = await loggedIn();
    await env.post('/api/auth/logout', undefined, { cookie });
    expect((await env.get('/api/auth/me', { cookie })).body).toEqual({
      user: null,
    });
  });
});
