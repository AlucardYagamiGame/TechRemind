import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimits } from '../config/rate-limits.ts';
import {
  createTestEnv,
  ipA,
  ipB,
  type StoredToken,
} from '../test-support/auth-env.ts';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['Date'],
    now: new Date('2026-11-29T10:00:00.000Z'),
  });
});

afterEach(() => {
  vi.useRealTimers();
});

const advance = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));

const path = '/api/auth/resend-verification';
const unverified = 'unverified@example.com';
const verified = 'verified@example.com';

async function setup(options: Parameters<typeof createTestEnv>[0] = {}) {
  const env = createTestEnv(options);
  await env.addUser({
    email: unverified,
    password: 'a good password',
    verified: false,
  });
  await env.addUser({
    email: verified,
    password: 'a good password',
    verified: true,
  });
  return env;
}

describe('POST /api/auth/resend-verification: success', () => {
  it('an Unverified account gets a new email and answers 204', async () => {
    const env = await setup();

    const response = await env.post(path, {
      email: unverified,
      language: 'en',
    });

    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(env.sentEmails).toHaveLength(1);
    expect(env.sentEmails[0]?.to).toBe(unverified);
    expect(env.tokens).toHaveLength(1);
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('the older link stops working and the new one verifies the account', async () => {
    const env = await setup();
    await env.post('/api/auth/register', {
      email: unverified,
      password: 'a good password',
      language: 'en',
    });
    advance(MINUTE);
    await env.post(path, { email: unverified, language: 'uk' });

    expect(env.sentEmails).toHaveLength(2);
    expect(
      (await env.post('/api/auth/verify-email', { token: env.tokenOfEmail(0) }))
        .status,
    ).toBe(400);
    expect(
      (await env.post('/api/auth/verify-email', { token: env.tokenOfEmail(1) }))
        .status,
    ).toBe(200);
  });

  it('matches the email after trimming and lowercasing', async () => {
    const env = await setup();
    const response = await env.post(path, {
      email: '  UNVERIFIED@Example.com ',
      language: 'en',
    });
    expect(response.status).toBe(204);
    expect(env.sentEmails).toHaveLength(1);
  });
});

describe('POST /api/auth/resend-verification: the same answer for every email', () => {
  it('unverified, unknown and verified emails get an identical 204 and nothing leaks', async () => {
    const env = await setup();

    const responses = [];
    for (const [index, email] of [
      unverified,
      'nobody@example.com',
      verified,
    ].entries()) {
      responses.push(
        await env.post(
          path,
          { email, language: 'en' },
          { ip: `203.0.113.${100 + index}` },
        ),
      );
    }

    for (const response of responses) {
      expect(response.status).toBe(204);
      expect(response.text).toBe('');
      expect(response.headers['set-cookie']).toBeUndefined();
      expect(response.headers['content-type']).toBe(
        responses[0]?.headers['content-type'],
      );
    }
  });

  it('sends nothing and writes nothing for an unknown and for a verified email', async () => {
    const env = await setup();
    await env.post(path, { email: 'nobody@example.com', language: 'en' });
    await env.post(path, { email: verified, language: 'en' }, { ip: ipB });

    expect(env.sentEmails).toHaveLength(0);
    expect(env.tokens).toHaveLength(0);
    expect(env.users).toHaveLength(2);
    expect(env.sessions.size).toBe(0);
  });
});

describe('POST /api/auth/resend-verification: invalid input', () => {
  it.each([
    [
      'a bad email',
      { email: 'nope', language: 'en' },
      { email: 'invalid_email' },
    ],
    ['a missing email', { language: 'en' }, { email: 'required' }],
    ['a missing language', { email: unverified }, { language: 'required' }],
    [
      'an unknown language',
      { email: unverified, language: 'pl' },
      { language: 'invalid_value' },
    ],
  ])('rejects %s with 400 and sends nothing', async (_name, body, fields) => {
    const env = await setup();
    const response = await env.post(path, body);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(response.body.error.fields).toEqual(fields);
    expect(env.sentEmails).toHaveLength(0);
  });
});

describe('POST /api/auth/resend-verification: failures', () => {
  it('502 email_send_failed for an Unverified account; the new row is deleted and the previous link keeps working', async () => {
    const env = await setup();
    await env.post(path, { email: unverified, language: 'en' });
    advance(MINUTE);
    env.emailSending.fail = true;

    const response = await env.post(path, {
      email: unverified,
      language: 'en',
    });

    expect(response.status).toBe(502);
    expect(response.body.error.code).toBe('email_send_failed');
    expect(env.tokens).toHaveLength(1);
    expect(
      (await env.post('/api/auth/verify-email', { token: env.tokenOfEmail(0) }))
        .status,
    ).toBe(200);
  });

  it('an unknown email never reaches the sender, so a failing provider does not change its answer', async () => {
    const env = await setup();
    env.emailSending.fail = true;
    expect(
      (await env.post(path, { email: 'nobody@example.com', language: 'en' }))
        .status,
    ).toBe(204);
  });

  it('503 email_daily_limit_reached for every kind of email when the cap is reached', async () => {
    const env = await setup({ dailyLimit: 1 });
    const row: StoredToken = {
      id: 'old',
      userId: 'someone',
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 24 * HOUR),
      usedAt: null,
      isLatest: true,
      sequence: 0,
    };
    env.tokens.push(row);

    for (const [index, email] of [
      unverified,
      'nobody@example.com',
      verified,
    ].entries()) {
      const response = await env.post(
        path,
        { email, language: 'en' },
        { ip: `203.0.113.${100 + index}` },
      );
      expect(response.status).toBe(503);
      expect(response.body.error.code).toBe('email_daily_limit_reached');
    }
    expect(env.sentEmails).toHaveLength(0);
    expect(env.tokens).toHaveLength(1);
  });
});

describe('POST /api/auth/resend-verification: limits (shared with register)', () => {
  it('60 seconds per email: the second request is refused with 429 too_many_attempts, allowed after 60 seconds', async () => {
    const env = await setup({ limits: rateLimits });
    expect(
      (await env.post(path, { email: unverified, language: 'en' })).status,
    ).toBe(204);

    advance(59 * SECOND);
    const refused = await env.post(path, { email: unverified, language: 'en' });
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('too_many_attempts');
    expect(env.sentEmails).toHaveLength(1);

    advance(SECOND);
    expect(
      (await env.post(path, { email: unverified, language: 'en' })).status,
    ).toBe(204);
  });

  it('a registration and a Resend of the same email add up (shared limiters)', async () => {
    const env = createTestEnv({ limits: rateLimits });
    expect(
      (
        await env.post('/api/auth/register', {
          email: unverified,
          password: 'a good password',
          language: 'en',
        })
      ).status,
    ).toBe(201);
    const refused = await env.post(path, { email: unverified, language: 'en' });
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('too_many_attempts');
  });

  it('5 per hour per email, also for an unknown email (the 429 must not show which emails exist)', async () => {
    const env = await setup({ limits: rateLimits });
    for (const email of [unverified, 'nobody@example.com']) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        expect(
          (
            await env.post(
              path,
              { email, language: 'en' },
              { ip: `203.0.113.${50 + attempt}` },
            )
          ).status,
        ).toBe(204);
        advance(61 * SECOND);
      }
      const refused = await env.post(
        path,
        { email, language: 'en' },
        { ip: '203.0.113.99' },
      );
      expect(refused.status).toBe(429);
      expect(refused.body.error.code).toBe('too_many_attempts');
      advance(HOUR);
    }
  });

  it('5 per hour per IP address, for any kind of email; another IP is not affected', async () => {
    const env = await setup({ limits: rateLimits });
    const emails = [
      unverified,
      verified,
      'a@example.com',
      'b@example.com',
      'c@example.com',
    ];
    for (const email of emails) {
      expect(
        (await env.post(path, { email, language: 'en' }, { ip: ipA })).status,
      ).toBe(204);
    }
    const refused = await env.post(
      path,
      { email: 'd@example.com', language: 'en' },
      { ip: ipA },
    );
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('too_many_attempts');

    expect(
      (
        await env.post(
          path,
          { email: 'd@example.com', language: 'en' },
          { ip: ipB },
        )
      ).status,
    ).toBe(204);
  });

  it('does not count a refused request (429)', async () => {
    const env = await setup({ limits: rateLimits });
    expect(
      (await env.post(path, { email: unverified, language: 'en' })).status,
    ).toBe(204);
    expect(
      (await env.post(path, { email: unverified, language: 'en' })).status,
    ).toBe(429);
    expect(
      (await env.post(path, { email: unverified, language: 'en' })).status,
    ).toBe(429);
    for (const email of [
      'a@example.com',
      verified,
      'b@example.com',
      'c@example.com',
    ]) {
      expect((await env.post(path, { email, language: 'en' })).status).toBe(
        204,
      );
    }
    expect(
      (await env.post(path, { email: 'd@example.com', language: 'en' })).status,
    ).toBe(429);
  });

  it('does not count a 502: the User can click "Resend email" again at once', async () => {
    const env = await setup({ limits: rateLimits });
    env.emailSending.fail = true;
    expect(
      (await env.post(path, { email: unverified, language: 'en' })).status,
    ).toBe(502);
    expect(
      (await env.post(path, { email: unverified, language: 'en' })).status,
    ).toBe(502);
    env.emailSending.fail = false;
    expect(
      (await env.post(path, { email: unverified, language: 'en' })).status,
    ).toBe(204);
    expect(env.sentEmails).toHaveLength(1);
    expect(
      (await env.post(path, { email: unverified, language: 'en' })).status,
    ).toBe(429);
  });

  it('6 failed sends (502) do not use up the 5 per hour per email or per IP address', async () => {
    const env = await setup({ limits: rateLimits });
    env.emailSending.fail = true;
    for (let index = 0; index < 6; index += 1) {
      expect(
        (await env.post(path, { email: unverified, language: 'en' })).status,
      ).toBe(502);
    }
    env.emailSending.fail = false;
    for (let index = 0; index < 5; index += 1) {
      expect(
        (await env.post(path, { email: unverified, language: 'en' })).status,
      ).toBe(204);
      advance(61 * SECOND);
    }
    expect(
      (await env.post(path, { email: unverified, language: 'en' })).status,
    ).toBe(429);
  });
});
