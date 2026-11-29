// GET /api/auth/me and POST /api/auth/logout, and the life of the login cookie (in-memory repositories).
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cookieFrom, createTestEnv, setCookieLine, sha256, tokenOfCookie } from '../test-support/auth-env.ts';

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
  // In production the Origin header is required.
  const headers: Record<string, string> = options.isProduction ? { Origin: 'https://app.test', Host: 'app.test' } : {};
  const response = await env.post('/api/auth/login', { email, password }, { headers });
  const cookie = cookieFrom(response, options.isProduction ? '__Host-auth' : 'auth') as string;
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
    expect(response.body).toEqual({ user: { email, role: 'user' } });
  });

  it('finds the cookie among other cookies', async () => {
    const { env, cookie } = await loggedIn();
    const response = await env.get('/api/auth/me', { cookie: `theme=dark; ${cookie}; other=1` });
    expect(response.body).toEqual({ user: { email, role: 'user' } });
  });

  it.each([
    ['an unknown token', 'auth=not-a-real-token'],
    ['an empty cookie value', 'auth='],
    ['a cookie of another name', 'session=abc'],
    ['a cookie with a broken percent escape', 'auth=%E0%A4%A'],
  ])('treats %s as a Guest', async (_name, cookie) => {
    const env = createTestEnv();
    const response = await env.get('/api/auth/me', { cookie });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ user: null });
  });

  it('does not accept the development cookie name in production', async () => {
    const { env, cookie } = await loggedIn({ isProduction: true });
    // In production the cookie is __Host-auth: the same value under the name `auth` is ignored.
    const response = await env.get('/api/auth/me', { cookie: `auth=${tokenOfCookie(cookie)}` });
    expect(response.body).toEqual({ user: null });
  });

  it('an expired session gives a Guest and its row is deleted', async () => {
    const { env, cookie } = await loggedIn();
    advance(30 * DAY - 1);
    expect((await env.get('/api/auth/me', { cookie })).body.user).not.toBeNull();

    // The expiry was moved by the request above (at most once per day); go beyond the new expiry.
    advance(30 * DAY + HOUR);
    const response = await env.get('/api/auth/me', { cookie });
    expect(response.body).toEqual({ user: null });
    expect(env.sessions.size).toBe(0);
  });

  it('is expired exactly 30 days after login', async () => {
    const env = createTestEnv();
    await env.addUser({ email, password, verified: true });
    const login = await env.post('/api/auth/login', { email, password });
    const cookie = cookieFrom(login) as string;

    advance(30 * DAY);
    expect((await env.get('/api/auth/me', { cookie })).body).toEqual({ user: null });
    expect(env.sessions.size).toBe(0);
  });
});

describe('the expiry is extended at most once per day', () => {
  it('does not write or set a cookie within the first day', async () => {
    const { env, cookie } = await loggedIn();
    const key = sha256(tokenOfCookie(cookie));
    const original = env.sessions.get(key)?.expiresAt.getTime();

    advance(23 * HOUR);
    const response = await env.get('/api/auth/me', { cookie });

    expect(response.body.user).toEqual({ email, role: 'user' });
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(env.sessions.get(key)?.expiresAt.getTime()).toBe(original);
  });

  it('extends to 30 days from now after a day and sends the cookie again, then waits another day', async () => {
    const { env, cookie } = await loggedIn();
    const key = sha256(tokenOfCookie(cookie));

    advance(DAY);
    const first = await env.get('/api/auth/me', { cookie });
    expect(first.body.user).not.toBeNull();
    expect(env.sessions.get(key)?.expiresAt.getTime()).toBe(Date.now() + 30 * DAY);
    const line = setCookieLine(first, 'auth') as string;
    expect(line).toBeDefined();
    expect(line).toMatch(/Max-Age=2592000/);
    expect(cookieFrom(first)).toBe(cookie);

    advance(HOUR);
    const second = await env.get('/api/auth/me', { cookie });
    expect(second.headers['set-cookie']).toBeUndefined();
    expect(env.sessions.get(key)?.expiresAt.getTime()).toBe(startTime.getTime() + DAY + 30 * DAY);

    advance(DAY);
    expect((await env.get('/api/auth/me', { cookie })).headers['set-cookie']).toBeDefined();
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
    expect((await env.get('/api/auth/me', { cookie })).body).toEqual({ user: null });
  });

  it('only deletes the session of this cookie (other devices stay logged in)', async () => {
    const { env, cookie } = await loggedIn();
    const other = await env.post('/api/auth/login', { email, password });
    const otherCookie = cookieFrom(other) as string;

    await env.post('/api/auth/logout', undefined, { cookie });

    expect(env.sessions.size).toBe(1);
    expect((await env.get('/api/auth/me', { cookie: otherCookie })).body.user).not.toBeNull();
  });

  it('is fine without a cookie and with an unknown cookie (204, nothing changes)', async () => {
    const { env } = await loggedIn();
    expect((await env.post('/api/auth/logout')).status).toBe(204);
    expect((await env.post('/api/auth/logout', undefined, { cookie: 'auth=unknown' })).status).toBe(204);
    expect(env.sessions.size).toBe(1);
  });

  it('clears the __Host-auth cookie with Secure in production', async () => {
    const { env, cookie } = await loggedIn({ isProduction: true });
    const headers = { Origin: 'https://app.test', Host: 'app.test' };
    const response = await env.post('/api/auth/logout', undefined, { cookie, headers });

    expect(response.status).toBe(204);
    const line = setCookieLine(response, '__Host-auth') as string;
    expect(line).toMatch(/Secure/);
    expect(line).toMatch(/Path=\//);
    expect(env.sessions.size).toBe(0);
  });
});

describe('the login cookie', () => {
  it('login sets auth in development: HttpOnly, SameSite=Lax, Path=/, about 30 days, no Secure, no Domain', async () => {
    const { response } = await loggedIn();
    const line = setCookieLine(response, 'auth') as string;
    expect(line).toMatch(/Path=\//);
    expect(line).toMatch(/HttpOnly/);
    expect(line).toMatch(/SameSite=Lax/);
    expect(line).toMatch(/Max-Age=2592000/);
    expect(line).not.toMatch(/Secure/);
    expect(line).not.toMatch(/Domain/i);
  });

  it('login sets __Host-auth in production: Secure, Path=/, no Domain', async () => {
    const env = createTestEnv({ isProduction: true });
    await env.addUser({ email, password, verified: true });
    const response = await env.post('/api/auth/login', { email, password }, { headers: { Origin: 'https://app.test', Host: 'app.test' } });

    expect(response.status).toBe(200);
    const line = setCookieLine(response, '__Host-auth') as string;
    expect(line).toMatch(/Secure/);
    expect(line).toMatch(/HttpOnly/);
    expect(line).toMatch(/SameSite=Lax/);
    expect(line).toMatch(/Path=\//);
    expect(line).not.toMatch(/Domain/i);
    expect(setCookieLine(response, 'auth')).toBeUndefined();
  });

  it('a request through supertest agent keeps working as a Guest without cookies', async () => {
    const env = createTestEnv();
    const response = await request(env.app).get('/api/auth/me');
    expect(response.body).toEqual({ user: null });
  });
});
