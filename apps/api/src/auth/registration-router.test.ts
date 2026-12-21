import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cookieFrom,
  createTestEnv,
  hashOf,
  setCookieLine,
  sha256,
  tokenOfCookie,
  type TestEnv,
} from '../test-support/auth-env.ts';

const email = 'user@example.com';
const requestPath = '/api/auth/register/request-code';
const checkPath = '/api/auth/register/check-code';

async function requestCode(env: TestEnv, extra: object = {}, ip?: string) {
  const response = await env.post(
    requestPath,
    { email, language: 'en', ...extra },
    ip ? { ip } : {},
  );
  return { response, attemptId: response.body.attemptId as string };
}

const check = (env: TestEnv, attemptId: string, code: string) =>
  env.post(checkPath, { attemptId, code });

const otherThan = (code: string) => (code === '000000' ? '000001' : '000000');

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date('2026-12-14T10:00:00.000Z'),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('POST /api/auth/register/request-code', () => {
  it('sends a code, stores only its hash and creates no account', async () => {
    const env = createTestEnv();
    const { response, attemptId } = await requestCode(env, {
      email: '  User@Example.com ',
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ attemptId: expect.any(String) });
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(env.sentEmails[0]?.to).toBe(email);
    expect(env.codes[0]).toMatchObject({ attemptId, email });
    expect(env.codes[0]?.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(env.users).toHaveLength(0);
  });

  it('refuses the email of a verified account and sends nothing', async () => {
    const env = createTestEnv();
    await env.addUser({ email, password: 'password-1', verified: true });
    const { response } = await requestCode(env);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('email_taken');
    expect(env.sentEmails).toHaveLength(0);
  });

  it('is 503 at the daily cap and creates nothing', async () => {
    const env = createTestEnv({ dailyLimit: 1 });
    await requestCode(env);
    const { response } = await requestCode(env, {
      email: 'other@example.com',
    });

    expect(response.status).toBe(503);
    expect(env.codes).toHaveLength(1);
  });
});

describe('POST /api/auth/register/check-code', () => {
  it('gives one and the same error for a wrong code and an unknown attempt', async () => {
    const env = createTestEnv();
    const { attemptId } = await requestCode(env);
    const code = env.codeOfEmail();
    const wrong = await check(env, attemptId, otherThan(code));
    const unknown = await check(
      env,
      '00000000-0000-4000-8000-000000000000',
      code,
    );

    expect(wrong.status).toBe(400);
    expect(wrong.body.error.code).toBe('invalid_or_expired_code');
    expect(unknown.body).toEqual(wrong.body);
  });

  it('refuses the right code after 5 wrong entries, and a new code works', async () => {
    const env = createTestEnv();
    const { attemptId } = await requestCode(env);
    const code = env.codeOfEmail();
    for (let entry = 0; entry < 5; entry += 1)
      await check(env, attemptId, otherThan(code));

    expect((await check(env, attemptId, code)).status).toBe(400);

    await requestCode(env, { attemptId });
    expect((await check(env, attemptId, env.codeOfEmail())).status).toBe(204);
  });

  it('refuses the code at 15 minutes', async () => {
    const env = createTestEnv();
    const { attemptId } = await requestCode(env);
    const code = env.codeOfEmail();

    vi.setSystemTime(new Date('2026-12-14T10:14:59.999Z'));
    expect((await check(env, attemptId, code)).status).toBe(204);
    vi.setSystemTime(new Date('2026-12-14T10:15:00.000Z'));
    expect((await check(env, attemptId, code)).status).toBe(400);
  });
});

describe('POST /api/auth/register/complete', () => {
  it('uses the __Host-auth cookie in production and stores only the hash of its token', async () => {
    const env = createTestEnv({ isProduction: true });
    const headers = { Origin: 'https://app.test', Host: 'app.test' };
    const sent = await env.post(
      requestPath,
      { email, language: 'en' },
      { headers },
    );
    const response = await env.post(
      '/api/auth/register/complete',
      {
        attemptId: sent.body.attemptId as string,
        code: env.codeOfEmail(),
        password: 'password-1',
      },
      { headers },
    );

    const pair = cookieFrom(response, '__Host-auth') as string;
    expect(setCookieLine(response, '__Host-auth')).toContain('; Secure');
    expect(env.sessions.has(sha256(tokenOfCookie(pair)))).toBe(true);
  });

  const password = 'password-1';
  const complete = (
    env: TestEnv,
    attemptId: string,
    code: string,
    secret = password,
  ) =>
    env.post('/api/auth/register/complete', {
      attemptId,
      code,
      password: secret,
    });

  async function ready(env: TestEnv) {
    const { attemptId } = await requestCode(env);
    return { attemptId, code: env.codeOfEmail() };
  }

  it('creates a verified account, starts a session and sets the cookie', async () => {
    const env = createTestEnv();
    const { attemptId, code } = await ready(env);
    const response = await complete(env, attemptId, code);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: { email, role: 'user', avatarUrl: null },
    });
    expect(env.users[0]).toMatchObject({ passwordHash: hashOf(password) });
    expect(env.users[0]?.emailVerifiedAt).not.toBeNull();
    const me = await env.get('/api/auth/me', {
      cookie: cookieFrom(response) as string,
    });
    expect(me.body.user.email).toBe(email);
  });

  it('works only once', async () => {
    const env = createTestEnv();
    const { attemptId, code } = await ready(env);
    await complete(env, attemptId, code);
    const again = await complete(env, attemptId, code, 'password-2');

    expect(again.status).toBe(400);
    expect(again.body.error.code).toBe('invalid_or_expired_code');
    expect(env.users[0]?.passwordHash).toBe(hashOf(password));
    expect(env.sessions.size).toBe(1);
  });

  it('refuses a wrong code and creates nothing', async () => {
    const env = createTestEnv();
    const { attemptId, code } = await ready(env);
    const response = await complete(env, attemptId, otherThan(code));

    expect(response.status).toBe(400);
    expect(env.users).toHaveLength(0);
    expect(env.codes[0]?.failedAttempts).toBe(1);
  });
});

describe('POST /api/auth/register/request-code: human check', () => {
  it('answers 400 captcha_failed and sends nothing when the check refuses', async () => {
    const env = createTestEnv();
    env.humanCheck.result = 'reject';
    const { response } = await requestCode(env, { turnstileToken: 'bad' });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('captcha_failed');
    expect(env.sentEmails).toHaveLength(0);
    expect(env.codes).toHaveLength(0);
    expect(env.users).toHaveLength(0);
  });

  it('refuses before the account lookup, so it does not reveal a registered email', async () => {
    const env = createTestEnv();
    await env.addUser({ email, password: 'password-1', verified: true });
    env.humanCheck.result = 'reject';
    const { response } = await requestCode(env);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('captcha_failed');
  });
});
