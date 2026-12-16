import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cookieFrom,
  createTestEnv,
  hashOf,
  ipA,
  ipB,
  relaxedLimits,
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

  it('sends a code for an Unverified account without touching it', async () => {
    const env = createTestEnv();
    await env.addUser({ email, password: 'password-1', verified: false });
    const before = env.users[0]?.passwordHash;
    const { response } = await requestCode(env);

    expect(response.status).toBe(200);
    expect(env.users[0]?.passwordHash).toBe(before);
  });

  it('refuses invalid input', async () => {
    const env = createTestEnv();
    for (const extra of [{ email: 'no' }, { attemptId: 'not-a-uuid' }]) {
      const { response } = await requestCode(env, extra);
      expect(response.status).toBe(400);
    }
    expect(env.sentEmails).toHaveLength(0);
  });

  it('replaces the code of the same attempt when asked again', async () => {
    const env = createTestEnv();
    const { attemptId } = await requestCode(env);
    const first = env.codeOfEmail();
    const again = await requestCode(env, { attemptId });
    const second = env.codeOfEmail();

    expect(again.attemptId).toBe(attemptId);
    if (first !== second)
      expect((await check(env, attemptId, first)).status).toBe(400);
    expect((await check(env, attemptId, second)).status).toBe(204);
  });

  it('keeps the code of one attempt working when someone else requests one for the same email', async () => {
    const env = createTestEnv();
    const mine = await requestCode(env);
    const myCode = env.codeOfEmail();
    const theirs = await requestCode(env, {}, ipB);

    expect(theirs.attemptId).not.toBe(mine.attemptId);
    expect((await check(env, mine.attemptId, myCode)).status).toBe(204);
  });

  it('starts a new attempt when the attemptId belongs to another email', async () => {
    const env = createTestEnv();
    const { attemptId } = await requestCode(env);
    const other = await requestCode(env, {
      email: 'other@example.com',
      attemptId,
    });

    expect(other.attemptId).not.toBe(attemptId);
  });

  it('a failed send is 502, keeps the earlier code and can be repeated at once', async () => {
    const env = createTestEnv({
      limits: {
        ...relaxedLimits,
        emailPerEmailCooldown: { limit: 1, windowMs: 60_000 },
      },
    });
    env.emailSending.fail = true;
    expect((await requestCode(env)).response.status).toBe(502);
    expect(env.codes).toHaveLength(0);

    env.emailSending.fail = false;
    expect((await requestCode(env)).response.status).toBe(200);
  });

  it('keeps the shared email limit', async () => {
    const env = createTestEnv({
      limits: {
        ...relaxedLimits,
        emailPerEmailCooldown: { limit: 1, windowMs: 60_000 },
      },
    });
    await requestCode(env);
    const { response } = await requestCode(env);

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('too_many_attempts');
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

describe('POST /api/auth/register/request-code: language, cap window, cleanup', () => {
  const hour = 60 * 60 * 1000;
  const advance = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));

  it('writes the email in the language of the request', async () => {
    const env = createTestEnv();
    await requestCode(env, { language: 'uk' });

    expect(env.sentEmails[0]?.subject).toBe('Ваш код підтвердження TechRemind');
  });

  it('counts a rolling 24 hours towards the daily cap', async () => {
    const env = createTestEnv({ dailyLimit: 1 });
    await requestCode(env);
    advance(24 * hour);
    expect((await requestCode(env)).response.status).toBe(503);

    advance(1);
    expect((await requestCode(env)).response.status).toBe(200);
  });

  it('removes codes older than 2 days', async () => {
    const env = createTestEnv();
    await requestCode(env);
    advance(48 * hour + 1);
    await requestCode(env);

    expect(env.codes).toHaveLength(1);
  });
});

describe('POST /api/auth/register/check-code', () => {
  it('accepts the right code more than once: it is not used up', async () => {
    const env = createTestEnv();
    const { attemptId } = await requestCode(env);
    const code = env.codeOfEmail();

    expect((await check(env, attemptId, code)).status).toBe(204);
    expect((await check(env, attemptId, code)).status).toBe(204);
    expect(env.codes[0]).toMatchObject({ usedAt: null, failedAttempts: 0 });
  });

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

  it('a code of a wrong form is a validation error and counts no attempt', async () => {
    const env = createTestEnv();
    const { attemptId } = await requestCode(env);
    const response = await check(env, attemptId, '12345');

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(env.codes[0]?.failedAttempts).toBe(0);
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

  it('a password that is too short or too long does not use the code', async () => {
    const env = createTestEnv();
    const { attemptId, code } = await ready(env);
    for (const secret of ['1234567', 'a'.repeat(129)]) {
      const response = await complete(env, attemptId, code, secret);
      expect(response.body.error.code).toBe('validation_error');
    }

    expect((await complete(env, attemptId, code)).status).toBe(201);
  });

  it('is 409 when the email became verified through another attempt, and keeps its password', async () => {
    const env = createTestEnv();
    const first = await ready(env);
    const second = await ready(env);
    await complete(env, first.attemptId, first.code);
    const response = await complete(
      env,
      second.attemptId,
      second.code,
      'password-2',
    );

    expect(response.status).toBe(409);
    expect(env.users).toHaveLength(1);
    expect(env.users[0]?.passwordHash).toBe(hashOf(password));
  });

  it('replaces the password of an Unverified account and verifies it', async () => {
    const env = createTestEnv();
    await env.addUser({ email, password: 'stranger-1', verified: false });
    const { attemptId, code } = await ready(env);
    const response = await complete(env, attemptId, code);

    expect(response.status).toBe(201);
    expect(env.users).toHaveLength(1);
    expect(env.users[0]?.passwordHash).toBe(hashOf(password));
    expect(env.users[0]?.emailVerifiedAt).not.toBeNull();
  });

  it('clears the failed login counter of this IP and email', async () => {
    const env = createTestEnv({
      limits: {
        ...relaxedLimits,
        loginFailed: { limit: 1, windowMs: 60_000 },
      },
    });
    const login = () => env.post('/api/auth/login', { email, password });
    await login();
    expect((await login()).status).toBe(429);
    const { attemptId, code } = await ready(env);
    await complete(env, attemptId, code);

    expect((await login()).status).toBe(200);
  });
});

describe('POST /api/auth/register/request-code: human check', () => {
  it('passes the token and the client IP to the check and never stores the token', async () => {
    const env = createTestEnv();
    const { response } = await requestCode(env, { turnstileToken: 'tok-1' });

    expect(response.status).toBe(200);
    expect(env.humanChecks).toEqual([{ token: 'tok-1', ip: ipA }]);
    expect(JSON.stringify(env.codes)).not.toContain('tok-1');
    expect(JSON.stringify(env.sentEmails)).not.toContain('tok-1');
  });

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

  it('answers 503 captcha_unavailable and sends nothing when the check is unavailable', async () => {
    const env = createTestEnv();
    env.humanCheck.result = 'unavailable';
    const { response } = await requestCode(env, { turnstileToken: 'tok' });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('captcha_unavailable');
    expect(env.sentEmails).toHaveLength(0);
    expect(env.codes).toHaveLength(0);
  });

  it('asks for the check on a resend too, even with the attemptId of the same email', async () => {
    const env = createTestEnv();
    const { attemptId } = await requestCode(env, { turnstileToken: 'tok-1' });
    env.humanCheck.result = 'reject';
    const again = await requestCode(env, { attemptId });

    expect(again.response.status).toBe(400);
    expect(again.response.body.error.code).toBe('captcha_failed');
    expect(env.sentEmails).toHaveLength(1);
  });

  it('refuses before the account lookup, so it does not reveal a registered email', async () => {
    const env = createTestEnv();
    await env.addUser({ email, password: 'password-1', verified: true });
    env.humanCheck.result = 'reject';
    const { response } = await requestCode(env);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('captcha_failed');
  });

  it('does not count a refused check towards the email limiters', async () => {
    const env = createTestEnv({
      limits: {
        ...relaxedLimits,
        emailPerEmailCooldown: { limit: 1, windowMs: 60_000 },
      },
    });
    env.humanCheck.result = 'reject';
    expect((await requestCode(env)).response.status).toBe(400);
    expect((await requestCode(env)).response.status).toBe(400);

    env.humanCheck.result = 'accept';
    expect((await requestCode(env)).response.status).toBe(200);
  });

  it('keeps the daily cap behind a valid check', async () => {
    const env = createTestEnv({ dailyLimit: 0 });
    const { response } = await requestCode(env, { turnstileToken: 'tok' });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('email_daily_limit_reached');
    expect(env.sentEmails).toHaveLength(0);
  });

  it('rejects a token longer than 2048 characters as invalid input', async () => {
    const env = createTestEnv();
    const { response } = await requestCode(env, {
      turnstileToken: 'x'.repeat(2049),
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(env.humanChecks).toHaveLength(0);
  });

  it('does not ask for the check on check-code and complete', async () => {
    const env = createTestEnv();
    const { attemptId } = await requestCode(env);
    const code = env.codeOfEmail();
    env.humanCheck.result = 'reject';
    const before = env.humanChecks.length;

    expect((await check(env, attemptId, code)).status).toBe(204);
    const complete = await env.post('/api/auth/register/complete', {
      attemptId,
      code,
      password: 'password-1',
    });
    expect(complete.status).toBe(201);
    expect(env.humanChecks).toHaveLength(before);
  });
});
