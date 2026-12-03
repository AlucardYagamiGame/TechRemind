import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimits } from '../config/rate-limits.ts';
import {
  cookieFrom,
  createTestEnv,
  ipA,
  ipB,
  setCookieLine,
  sha256,
  tokenOfCookie,
} from '../test-support/auth-env.ts';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const startTime = new Date('2026-11-29T10:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: startTime });
});

afterEach(() => {
  vi.useRealTimers();
});

const advance = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));

const path = '/api/auth/verify-email';
const email = 'new.user@example.com';
const password = 'correct horse';

async function register(env: ReturnType<typeof createTestEnv>) {
  const response = await env.post('/api/auth/register', {
    email,
    password,
    language: 'en',
  });
  expect(response.status).toBe(201);
  return env.tokenOfEmail();
}

describe('POST /api/auth/verify-email: success', () => {
  it('verifies the account, logs in with a cookie and answers { user: { email, role } }', async () => {
    const env = createTestEnv();
    const token = await register(env);

    const response = await env.post(path, { token });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ user: { email, role: 'user' } });
    expect(JSON.stringify(response.body)).not.toMatch(/hash|password/i);
    expect(env.users[0]?.emailVerifiedAt?.toISOString()).toBe(
      startTime.toISOString(),
    );
    expect(env.tokens[0]?.usedAt?.toISOString()).toBe(startTime.toISOString());
  });

  it('sets an HttpOnly, SameSite=Lax, Path=/ cookie for about 30 days (not Secure in development)', async () => {
    const env = createTestEnv();
    const response = await env.post(path, { token: await register(env) });

    const line = setCookieLine(response, 'auth') as string;
    expect(line).toBeDefined();
    expect(line).toMatch(/; Path=\//);
    expect(line).toMatch(/; HttpOnly/);
    expect(line).toMatch(/; SameSite=Lax/);
    expect(line).toMatch(/; Max-Age=2592000/);
    expect(line).not.toMatch(/; Secure/);
    expect(line).not.toMatch(/Domain=/i);
  });

  it('uses the __Host-auth cookie with Secure in production', async () => {
    const env = createTestEnv({ isProduction: true });
    await env.post(
      '/api/auth/register',
      { email, password, language: 'en' },
      { headers: { Origin: 'https://app.test', Host: 'app.test' } },
    );
    const response = await env.post(
      path,
      { token: env.tokenOfEmail() },
      { headers: { Origin: 'https://app.test', Host: 'app.test' } },
    );

    expect(response.status).toBe(200);
    const line = setCookieLine(response, '__Host-auth') as string;
    expect(line).toBeDefined();
    expect(line).toMatch(/; Secure/);
    expect(line).toMatch(/; Path=\//);
    expect(line).not.toMatch(/Domain=/i);
    expect(cookieFrom(response, 'auth')).toBeUndefined();
  });

  it('stores only the SHA-256 hash of the session token in auth_sessions, valid for 30 days', async () => {
    const env = createTestEnv();
    const response = await env.post(path, { token: await register(env) });

    const sessionToken = tokenOfCookie(cookieFrom(response) as string);
    expect(env.sessions.size).toBe(1);
    const row = env.sessions.get(sha256(sessionToken));
    expect(row).toBeDefined();
    expect(row?.userId).toBe(env.users[0]?.id);
    expect(row?.expiresAt.getTime()).toBe(startTime.getTime() + 30 * 24 * HOUR);
    expect(JSON.stringify([...env.sessions.keys()])).not.toContain(
      sessionToken,
    );
  });

  it('the cookie logs the User in (GET /api/auth/me)', async () => {
    const env = createTestEnv();
    const response = await env.post(path, { token: await register(env) });

    const me = await env.get('/api/auth/me', {
      cookie: cookieFrom(response) as string,
    });
    expect(me.body).toEqual({ user: { email, role: 'user' } });
  });

  it('keeps the role of the account (admin)', async () => {
    const env = createTestEnv();
    const user = await env.addUser({
      email: 'boss@example.com',
      password,
      verified: false,
      role: 'admin',
    });
    await env.post('/api/auth/resend-verification', {
      email: user.email,
      language: 'en',
    });
    const response = await env.post(path, { token: env.tokenOfEmail() });
    expect(response.body).toEqual({
      user: { email: 'boss@example.com', role: 'admin' },
    });
  });
});

describe('POST /api/auth/verify-email: the link lifetime of 24 hours', () => {
  it('is valid after 23 hours 59 minutes', async () => {
    const env = createTestEnv();
    const token = await register(env);
    advance(24 * HOUR - MINUTE);

    expect((await env.post(path, { token })).status).toBe(200);
  });

  it('is invalid at exactly 24 hours: 400 invalid_or_expired_link, nothing changes, no cookie', async () => {
    const env = createTestEnv();
    const token = await register(env);
    advance(24 * HOUR);

    const response = await env.post(path, { token });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_or_expired_link');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(env.users[0]?.emailVerifiedAt).toBeNull();
    expect(env.sessions.size).toBe(0);
    expect(env.tokens[0]?.usedAt).toBeNull();
  });
});

describe('POST /api/auth/verify-email: invalid links (one error, no cookie, no change)', () => {
  async function expectInvalid(
    env: ReturnType<typeof createTestEnv>,
    token: string,
  ) {
    const response = await env.post(path, { token });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_or_expired_link');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(env.sessions.size).toBe(0);
  }

  it('an unknown token', async () => {
    const env = createTestEnv();
    await register(env);
    await expectInvalid(env, 'a'.repeat(43));
    expect(env.users[0]?.emailVerifiedAt).toBeNull();
  });

  it('a changed token (one character different)', async () => {
    const env = createTestEnv();
    const token = await register(env);
    const changed = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
    await expectInvalid(env, changed);
    expect(env.users[0]?.emailVerifiedAt).toBeNull();
    expect(env.tokens[0]?.usedAt).toBeNull();
  });

  it('a token that was already used', async () => {
    const env = createTestEnv();
    const token = await register(env);
    expect((await env.post(path, { token })).status).toBe(200);
    expect(env.sessions.size).toBe(1);

    const again = await env.post(path, { token });
    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('invalid_or_expired_link');
    expect(again.headers['set-cookie']).toBeUndefined();
    expect(env.sessions.size).toBe(1);
  });

  it('a token replaced by a newer email', async () => {
    const env = createTestEnv();
    const first = await register(env);
    advance(MINUTE);
    await env.post('/api/auth/resend-verification', { email, language: 'en' });

    await expectInvalid(env, first);
    expect(env.users[0]?.emailVerifiedAt).toBeNull();
  });

  it('a link of an account that is already verified, when the link was used', async () => {
    const env = createTestEnv();
    const token = await register(env);
    await env.post(path, { token });
    env.sessions.clear();

    await expectInvalid(env, token);
  });

  it('a link of an expired token', async () => {
    const env = createTestEnv();
    const token = await register(env);
    advance(25 * HOUR);
    await expectInvalid(env, token);
  });

  it('a token whose email was never sent (the row was deleted after a failed send)', async () => {
    const env = createTestEnv();
    env.emailSending.fail = true;
    await env.post('/api/auth/register', { email, password, language: 'en' });
    expect(env.tokens).toHaveLength(0);
    await expectInvalid(env, 'a'.repeat(43));
  });

  it('two parallel requests with the same valid token: exactly one logs in', async () => {
    const env = createTestEnv();
    const token = await register(env);

    const [first, second] = await Promise.all([
      env.post(path, { token }),
      env.post(path, { token }),
    ]);

    expect([first.status, second.status].sort()).toEqual([200, 400]);
    expect(env.sessions.size).toBe(1);
    expect(env.users[0]?.emailVerifiedAt).not.toBeNull();
  });
});

describe('POST /api/auth/verify-email: invalid input (400 validation_error)', () => {
  it.each([
    ['a missing token', {}, { token: 'required' }],
    ['an empty token', { token: '' }, { token: 'required' }],
    [
      'a token over 200 characters',
      { token: 'a'.repeat(201) },
      { token: 'too_long' },
    ],
    ['a token that is not a string', { token: 123 }, { token: 'invalid_type' }],
  ])('rejects %s', async (_name, body, fields) => {
    const env = createTestEnv();
    const response = await env.post(path, body);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(response.body.error.fields).toEqual(fields);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('accepts a token of exactly 200 characters and answers invalid_or_expired_link for an unknown one', async () => {
    const env = createTestEnv();
    const response = await env.post(path, { token: 'a'.repeat(200) });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('invalid_or_expired_link');
  });

  it('rejects a request without a body', async () => {
    const env = createTestEnv();
    expect((await env.post(path)).status).toBe(400);
  });
});

describe('POST /api/auth/verify-email: the login counters (real limits)', () => {
  const wrong = { email, password: 'not the password' };

  it('are reset for the same IP and email: the same IP can fail 5 more times', async () => {
    const env = createTestEnv({ limits: rateLimits });
    const token = await register(env);
    advance(61 * SECOND);

    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect(
        (await env.post('/api/auth/login', wrong, { ip: ipA })).status,
      ).toBe(401);
    }
    expect((await env.post(path, { token }, { ip: ipA })).status).toBe(200);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect(
        (await env.post('/api/auth/login', wrong, { ip: ipA })).status,
      ).toBe(401);
    }
    expect((await env.post('/api/auth/login', wrong, { ip: ipA })).status).toBe(
      429,
    );
  });

  it('are NOT reset for another IP address (option B)', async () => {
    const env = createTestEnv({ limits: rateLimits });
    const token = await register(env);
    advance(61 * SECOND);

    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect(
        (await env.post('/api/auth/login', wrong, { ip: ipB })).status,
      ).toBe(401);
    }
    expect((await env.post(path, { token }, { ip: ipA })).status).toBe(200);

    expect((await env.post('/api/auth/login', wrong, { ip: ipB })).status).toBe(
      401,
    );
    expect((await env.post('/api/auth/login', wrong, { ip: ipB })).status).toBe(
      429,
    );
  });

  it('a refused verification (invalid link) resets nothing', async () => {
    const env = createTestEnv({ limits: rateLimits });
    await register(env);
    advance(61 * SECOND);

    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect(
        (await env.post('/api/auth/login', wrong, { ip: ipA })).status,
      ).toBe(401);
    }
    expect(
      (await env.post(path, { token: 'a'.repeat(43) }, { ip: ipA })).status,
    ).toBe(400);

    expect((await env.post('/api/auth/login', wrong, { ip: ipA })).status).toBe(
      401,
    );
    expect((await env.post('/api/auth/login', wrong, { ip: ipA })).status).toBe(
      429,
    );
  });

  it('after verification the correct password logs in even though earlier attempts were "not verified"', async () => {
    const env = createTestEnv({ limits: rateLimits });
    const token = await register(env);
    advance(61 * SECOND);

    for (let attempt = 0; attempt < 2; attempt += 1) {
      const refused = await env.post(
        '/api/auth/login',
        { email, password },
        { ip: ipA },
      );
      expect(refused.status).toBe(403);
      expect(refused.body.error.code).toBe('email_not_verified');
    }
    expect((await env.post(path, { token }, { ip: ipA })).status).toBe(200);
    expect(
      (await env.post('/api/auth/login', { email, password }, { ip: ipA }))
        .status,
    ).toBe(200);
  });
});
