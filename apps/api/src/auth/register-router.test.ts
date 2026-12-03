import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimits } from '../config/rate-limits.ts';
import { verificationEmail } from '../email/templates.ts';
import {
  appBaseUrl,
  createTestEnv,
  hashOf,
  ipA,
  ipB,
  sha256,
  type StoredToken,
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
  vi.restoreAllMocks();
});

const advance = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));

const valid = {
  email: 'new.user@example.com',
  password: 'correct horse',
  language: 'en',
};

describe('POST /api/auth/register: success', () => {
  it('creates an Unverified account, sends the email, sets no cookie and does not log in', async () => {
    const env = createTestEnv();

    const response = await env.post('/api/auth/register', valid);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ status: 'verification_email_sent' });
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(env.users).toHaveLength(1);
    expect(env.users[0]).toMatchObject({
      email: 'new.user@example.com',
      role: 'user',
      emailVerifiedAt: null,
    });
    expect(env.sessions.size).toBe(0);
  });

  it('stores only a password hash, never the password', async () => {
    const env = createTestEnv();
    await env.post('/api/auth/register', valid);
    expect(env.users[0]?.passwordHash).toBe(hashOf('correct horse'));
    expect(JSON.stringify(env.users)).not.toContain('"correct horse"');
  });

  it('hashes with real Argon2id', async () => {
    const env = createTestEnv({ realPasswords: true });
    await env.post('/api/auth/register', valid);
    expect(env.users[0]?.passwordHash).toMatch(
      /^\$argon2id\$v=19\$m=19456,t=2,p=1\$/,
    );
  });

  it('trims and lowercases the email', async () => {
    const env = createTestEnv();
    const response = await env.post('/api/auth/register', {
      ...valid,
      email: '  New.User@Example.COM ',
    });
    expect(response.status).toBe(201);
    expect(env.users[0]?.email).toBe('new.user@example.com');
    expect(env.sentEmails[0]?.to).toBe('new.user@example.com');
  });

  it('sends one email with a link from APP_BASE_URL that is valid for 24 hours', async () => {
    const env = createTestEnv();
    await env.post('/api/auth/register', valid);

    expect(env.sentEmails).toHaveLength(1);
    const token = env.tokenOfEmail();
    expect(env.sentEmails[0]?.text).toContain(
      `${appBaseUrl}/verify-email?token=${token}`,
    );
    expect(env.tokens).toHaveLength(1);
    const row = env.tokens[0] as StoredToken;
    expect(row.id).toBe(sha256(token));
    expect(JSON.stringify(env.tokens)).not.toContain(token);
    expect(row.expiresAt.getTime() - row.createdAt.getTime()).toBe(24 * HOUR);
  });

  it('writes the email in the language of the request', async () => {
    const env = createTestEnv();
    await env.post(
      '/api/auth/register',
      { ...valid, language: 'uk' },
      { ip: ipA },
    );
    advance(MINUTE);
    await env.post('/api/auth/register', {
      ...valid,
      email: 'other@example.com',
      language: 'en',
    });

    const link = (index: number) =>
      `${appBaseUrl}/verify-email?token=${env.tokenOfEmail(index)}`;
    expect(env.sentEmails[0]?.subject).toBe(
      verificationEmail('uk', link(0)).subject,
    );
    expect(env.sentEmails[1]?.subject).toBe(
      verificationEmail('en', link(1)).subject,
    );
    expect(env.sentEmails[0]?.subject).not.toBe(env.sentEmails[1]?.subject);
  });
});

describe('POST /api/auth/register: invalid input (400, nothing changes, not counted)', () => {
  const cases: [string, unknown, Record<string, string>][] = [
    [
      'an email without @',
      { ...valid, email: 'not-an-email' },
      { email: 'invalid_email' },
    ],
    ['an empty email', { ...valid, email: '' }, { email: 'invalid_email' }],
    [
      'a missing email',
      { password: valid.password, language: 'en' },
      { email: 'required' },
    ],
    [
      'an email over 254 characters',
      { ...valid, email: `${'a'.repeat(250)}@example.com` },
      { email: 'too_long' },
    ],
    [
      'a password of 7 characters',
      { ...valid, password: '1234567' },
      { password: 'too_short' },
    ],
    [
      'a password over 128 characters',
      { ...valid, password: 'a'.repeat(129) },
      { password: 'too_long' },
    ],
    [
      'a missing password',
      { email: valid.email, language: 'en' },
      { password: 'required' },
    ],
    [
      'a missing language',
      { email: valid.email, password: valid.password },
      { language: 'required' },
    ],
    [
      'an unknown language',
      { ...valid, language: 'de' },
      { language: 'invalid_value' },
    ],
  ];

  it.each(cases)('rejects %s', async (_name, body, fields) => {
    const env = createTestEnv();
    const response = await env.post('/api/auth/register', body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(response.body.error.fields).toEqual(fields);
    expect(env.users).toHaveLength(0);
    expect(env.sentEmails).toHaveLength(0);
    expect(env.tokens).toHaveLength(0);
  });

  it('accepts the boundaries: password of 8 and of 128 characters, email of 254 characters', async () => {
    const env = createTestEnv();
    const longEmail = `${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(57)}.com`;
    expect(longEmail).toHaveLength(254);

    expect(
      (await env.post('/api/auth/register', { ...valid, password: '12345678' }))
        .status,
    ).toBe(201);
    expect(
      (
        await env.post('/api/auth/register', {
          ...valid,
          email: 'b@example.com',
          password: 'a'.repeat(128),
        })
      ).status,
    ).toBe(201);
    expect(
      (await env.post('/api/auth/register', { ...valid, email: longEmail }))
        .status,
    ).toBe(201);
  });

  it('rejects a malformed JSON body with 400 validation_error', async () => {
    const env = createTestEnv();
    const response = await env.post('/api/auth/register', '{"email": ', {
      headers: { 'Content-Type': 'application/json' },
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(JSON.stringify(response.body)).not.toMatch(
      /SyntaxError|node_modules|at /,
    );
  });

  it('rejects a missing body with 400 validation_error', async () => {
    const env = createTestEnv();
    const response = await env.post('/api/auth/register');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
  });

  it('does not count invalid requests in the limits: 6 invalid requests, then a valid one', async () => {
    const env = createTestEnv({ limits: rateLimits });
    for (let attempt = 0; attempt < 6; attempt += 1) {
      expect(
        (await env.post('/api/auth/register', { ...valid, password: 'short' }))
          .status,
      ).toBe(400);
    }
    expect((await env.post('/api/auth/register', valid)).status).toBe(201);
  });
});

describe('POST /api/auth/register: an existing email', () => {
  it('an Unverified account: replaces the password, sends a new link and answers the same 201', async () => {
    const env = createTestEnv();
    const first = await env.post('/api/auth/register', valid);
    advance(MINUTE);
    const second = await env.post('/api/auth/register', {
      ...valid,
      password: 'a brand new password',
    });

    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);
    expect(second.headers['set-cookie']).toBeUndefined();
    expect(env.users).toHaveLength(1);
    expect(env.users[0]?.passwordHash).toBe(hashOf('a brand new password'));
    expect(env.sentEmails).toHaveLength(2);
    expect(env.tokenOfEmail(0)).not.toBe(env.tokenOfEmail(1));
  });

  it('the previous link stops working and only the newest one verifies the account', async () => {
    const env = createTestEnv();
    await env.post('/api/auth/register', valid);
    advance(MINUTE);
    await env.post('/api/auth/register', valid);

    const oldLink = await env.post('/api/auth/verify-email', {
      token: env.tokenOfEmail(0),
    });
    expect(oldLink.status).toBe(400);
    expect(oldLink.body.error.code).toBe('invalid_or_expired_link');
    expect(env.users[0]?.emailVerifiedAt).toBeNull();

    const newLink = await env.post('/api/auth/verify-email', {
      token: env.tokenOfEmail(1),
    });
    expect(newLink.status).toBe(200);
    expect(env.users[0]?.emailVerifiedAt).not.toBeNull();
  });

  it('a verified account: 409 email_taken, nothing changes and no email is sent', async () => {
    const env = createTestEnv();
    await env.addUser({
      email: valid.email,
      password: 'original password',
      verified: true,
    });

    const response = await env.post('/api/auth/register', valid);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('email_taken');
    expect(env.users).toHaveLength(1);
    expect(env.users[0]?.passwordHash).toBe(hashOf('original password'));
    expect(env.sentEmails).toHaveLength(0);
    expect(env.tokens).toHaveLength(0);
  });

  it('matches the email after trimming and lowercasing (no second account)', async () => {
    const env = createTestEnv();
    await env.addUser({
      email: valid.email,
      password: 'original password',
      verified: true,
    });
    const response = await env.post('/api/auth/register', {
      ...valid,
      email: ' NEW.User@example.com',
    });
    expect(response.status).toBe(409);
    expect(env.users).toHaveLength(1);
  });

  it('an account that became verified during the request is not changed (409)', async () => {
    const env = createTestEnv();
    const user = await env.addUser({
      email: valid.email,
      password: 'original password',
      verified: false,
    });
    env.hooks.beforeReplacePassword = (row) => {
      row.emailVerifiedAt = new Date();
    };

    const response = await env.post('/api/auth/register', valid);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('email_taken');
    expect(user.passwordHash).toBe(hashOf('original password'));
    expect(env.sentEmails).toHaveLength(0);
  });

  it('two parallel registrations of a new email: the second one is treated as an existing Unverified account', async () => {
    const env = createTestEnv();
    env.hooks.beforeCreateUser = () => {
      env.hooks.beforeCreateUser = undefined;
      void env.addUser({
        email: valid.email,
        password: 'first password',
        verified: false,
      });
    };

    const response = await env.post('/api/auth/register', valid);

    expect(response.status).toBe(201);
    expect(env.users).toHaveLength(1);
    expect(env.users[0]?.passwordHash).toBe(hashOf('correct horse'));
    expect(env.sentEmails).toHaveLength(1);
  });

  it('two parallel registrations where the first one is already verified: 409', async () => {
    const env = createTestEnv();
    env.hooks.beforeCreateUser = () => {
      env.hooks.beforeCreateUser = undefined;
      void env.addUser({
        email: valid.email,
        password: 'first password',
        verified: true,
      });
    };

    const response = await env.post('/api/auth/register', valid);

    expect(response.status).toBe(409);
    expect(env.users[0]?.passwordHash).toBe(hashOf('first password'));
    expect(env.sentEmails).toHaveLength(0);
  });
});

describe('POST /api/auth/register: the email cannot be sent', () => {
  it('answers 502 email_send_failed; the account and the new password stay saved; the new token row is deleted', async () => {
    const env = createTestEnv();
    env.emailSending.fail = true;

    const response = await env.post('/api/auth/register', valid);

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('email_send_failed');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(env.users).toHaveLength(1);
    expect(env.users[0]?.passwordHash).toBe(hashOf('correct horse'));
    expect(env.tokens).toHaveLength(0);
  });

  it('the previous link keeps working after a failed send, the new password stays saved', async () => {
    const env = createTestEnv();
    await env.post('/api/auth/register', valid);
    advance(MINUTE);
    env.emailSending.fail = true;

    const failed = await env.post('/api/auth/register', {
      ...valid,
      password: 'another password',
    });

    expect(failed.status).toBe(502);
    expect(env.tokens).toHaveLength(1);
    expect(env.users[0]?.passwordHash).toBe(hashOf('another password'));
    const verified = await env.post('/api/auth/verify-email', {
      token: env.tokenOfEmail(0),
    });
    expect(verified.status).toBe(200);
  });

  it('does not leak the token, the link or the API key in the error', async () => {
    const env = createTestEnv();
    env.emailSending.fail = true;
    const response = await env.post('/api/auth/register', valid);
    expect(JSON.stringify(response.body)).not.toMatch(
      /token|verify-email|stack/i,
    );
  });
});

describe('POST /api/auth/register: the daily cap (EMAIL_DAILY_LIMIT)', () => {
  const sentTokens = (count: number, createdAt: Date): StoredToken[] =>
    Array.from({ length: count }, (_value, index) => ({
      id: `old-${index}-${createdAt.getTime()}`,
      userId: 'someone',
      createdAt,
      expiresAt: new Date(createdAt.getTime() + 24 * HOUR),
      usedAt: null,
      isLatest: true,
      sequence: index,
    }));

  it('250 emails in the last 24 hours: 503 email_daily_limit_reached, nothing is created or sent', async () => {
    const env = createTestEnv();
    env.tokens.push(...sentTokens(250, new Date(Date.now() - HOUR)));

    const response = await env.post('/api/auth/register', valid);

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('email_daily_limit_reached');
    expect(env.users).toHaveLength(0);
    expect(env.sentEmails).toHaveLength(0);
    expect(env.tokens).toHaveLength(250);
  });

  it('249 emails in the last 24 hours: still works (the 250th)', async () => {
    const env = createTestEnv();
    env.tokens.push(...sentTokens(249, new Date(Date.now() - HOUR)));
    expect((await env.post('/api/auth/register', valid)).status).toBe(201);
  });

  it('counts a rolling 24 hours: a row exactly 24 hours old still counts, an older one does not', async () => {
    const env = createTestEnv({ dailyLimit: 1 });
    env.tokens.push(...sentTokens(1, new Date(Date.now() - 24 * HOUR)));
    expect((await env.post('/api/auth/register', valid)).status).toBe(503);

    advance(MINUTE);
    expect(
      (
        await env.post('/api/auth/register', {
          ...valid,
          email: 'b@example.com',
        })
      ).status,
    ).toBe(201);
  });

  it('the cap is checked first: the same 503 for a new email, an unverified one and a verified one', async () => {
    const env = createTestEnv({ dailyLimit: 1 });
    await env.addUser({
      email: 'verified@example.com',
      password: 'a password',
      verified: true,
    });
    await env.addUser({
      email: 'unverified@example.com',
      password: 'a password',
      verified: false,
    });
    env.tokens.push(...sentTokens(1, new Date()));

    for (const email of [
      'verified@example.com',
      'unverified@example.com',
      'brand.new@example.com',
    ]) {
      const response = await env.post(
        '/api/auth/register',
        { ...valid, email },
        { ip: `203.0.113.${email.length}` },
      );
      expect(response.status).toBe(503);
      expect(response.body.error.code).toBe('email_daily_limit_reached');
    }
    expect(env.users).toHaveLength(2);
    expect(env.userByEmail('unverified@example.com')?.passwordHash).toBe(
      hashOf('a password'),
    );
  });

  it('removes token rows older than 2 days when a new email is created', async () => {
    const env = createTestEnv();
    env.tokens.push(...sentTokens(1, new Date(Date.now() - 49 * HOUR)));
    env.tokens.push(...sentTokens(1, new Date(Date.now() - 47 * HOUR)));
    await env.post('/api/auth/register', valid);
    expect(env.tokens).toHaveLength(2);
  });
});

describe('POST /api/auth/register: limits (real values)', () => {
  it('uses 1 request per 60 seconds per email: 429 too_many_attempts, allowed again after 60 seconds', async () => {
    const env = createTestEnv({ limits: rateLimits });
    expect((await env.post('/api/auth/register', valid)).status).toBe(201);

    advance(59 * SECOND);
    const refused = await env.post('/api/auth/register', valid);
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('too_many_attempts');
    expect(env.sentEmails).toHaveLength(1);

    advance(1 * SECOND);
    expect((await env.post('/api/auth/register', valid)).status).toBe(201);
  });

  it('allows 5 per hour per email and refuses the 6th', async () => {
    const env = createTestEnv({ limits: rateLimits });
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await env.post('/api/auth/register', valid)).status).toBe(201);
      advance(61 * SECOND);
    }
    const refused = await env.post('/api/auth/register', valid);
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('too_many_attempts');

    advance(HOUR);
    expect((await env.post('/api/auth/register', valid)).status).toBe(201);
  });

  it('allows 5 per hour per IP address (different emails) and refuses the 6th; another IP is not affected', async () => {
    const env = createTestEnv({ limits: rateLimits });
    for (let index = 0; index < 5; index += 1) {
      expect(
        (
          await env.post(
            '/api/auth/register',
            { ...valid, email: `user${index}@example.com` },
            { ip: ipA },
          )
        ).status,
      ).toBe(201);
    }
    const refused = await env.post(
      '/api/auth/register',
      { ...valid, email: 'user6@example.com' },
      { ip: ipA },
    );
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('too_many_attempts');
    expect(env.userByEmail('user6@example.com')).toBeUndefined();

    expect(
      (
        await env.post(
          '/api/auth/register',
          { ...valid, email: 'user6@example.com' },
          { ip: ipB },
        )
      ).status,
    ).toBe(201);
  });

  it('does not count a request that a limiter refused (429)', async () => {
    const env = createTestEnv({ limits: rateLimits });
    expect((await env.post('/api/auth/register', valid)).status).toBe(201);
    expect((await env.post('/api/auth/register', valid)).status).toBe(429);
    expect((await env.post('/api/auth/register', valid)).status).toBe(429);

    for (let index = 0; index < 4; index += 1) {
      expect(
        (
          await env.post('/api/auth/register', {
            ...valid,
            email: `user${index}@example.com`,
          })
        ).status,
      ).toBe(201);
    }
    expect(
      (
        await env.post('/api/auth/register', {
          ...valid,
          email: 'user9@example.com',
        })
      ).status,
    ).toBe(429);
  });

  it('counts a request that ends in 409 email_taken (listing emails stays slow)', async () => {
    const env = createTestEnv({ limits: rateLimits });
    await env.addUser({
      email: valid.email,
      password: 'original password',
      verified: true,
    });
    expect((await env.post('/api/auth/register', valid)).status).toBe(409);
    expect((await env.post('/api/auth/register', valid)).status).toBe(429);
  });

  it('does not count a request that ends in 502 email_send_failed: the next try is processed at once', async () => {
    const env = createTestEnv({ limits: rateLimits });
    env.emailSending.fail = true;
    expect((await env.post('/api/auth/register', valid)).status).toBe(502);
    expect((await env.post('/api/auth/register', valid)).status).toBe(502);
    env.emailSending.fail = false;
    expect((await env.post('/api/auth/register', valid)).status).toBe(201);
    expect((await env.post('/api/auth/register', valid)).status).toBe(429);
  });

  it('6 failed sends (502) do not use up the 5 per hour per email or per IP address', async () => {
    const env = createTestEnv({ limits: rateLimits });
    env.emailSending.fail = true;
    for (let index = 0; index < 6; index += 1) {
      expect((await env.post('/api/auth/register', valid)).status).toBe(502);
    }
    env.emailSending.fail = false;
    for (let index = 0; index < 5; index += 1) {
      expect((await env.post('/api/auth/register', valid)).status).toBe(201);
      advance(61 * SECOND);
    }
    expect((await env.post('/api/auth/register', valid)).status).toBe(429);
  });

  it('does not count requests that end in 503 (cap reached): 6 in a row are processed, none is refused', async () => {
    const env = createTestEnv({ limits: rateLimits, dailyLimit: 1 });
    env.tokens.push({
      id: 'old',
      userId: 'someone',
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 24 * HOUR),
      usedAt: null,
      isLatest: true,
      sequence: 0,
    });
    for (let index = 0; index < 6; index += 1) {
      expect(
        (
          await env.post('/api/auth/register', {
            ...valid,
            email: `user${index}@example.com`,
          })
        ).status,
      ).toBe(503);
    }
    for (let index = 0; index < 6; index += 1) {
      const response = await env.post('/api/auth/register', valid);
      expect(response.status).toBe(503);
      expect(response.body.error.code).toBe('email_daily_limit_reached');
    }
  });
});
