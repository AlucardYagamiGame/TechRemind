import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimits } from '../config/rate-limits.ts';
import {
  cookieFrom,
  createTestEnv,
  hashOf,
  ipA,
  ipB,
  sha256,
  tokenOfCookie,
} from '../test-support/auth-env.ts';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const startTime = new Date('2026-11-29T10:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: startTime });
});

afterEach(() => {
  vi.useRealTimers();
});

const advance = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));

const path = '/api/auth/login';
const email = 'user@example.com';
const password = 'correct horse';
const newEmail = 'new@example.com';

async function setup(options: Parameters<typeof createTestEnv>[0] = {}) {
  const env = createTestEnv(options);
  await env.addUser({ email, password, verified: true });
  await env.addUser({ email: newEmail, password, verified: false });
  return env;
}

describe('POST /api/auth/login: success', () => {
  it('logs in a verified account: 200 { user } and a cookie; the session row holds only the hash', async () => {
    const env = await setup();

    const response = await env.post(path, { email, password });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ user: { email, role: 'user' } });
    expect(JSON.stringify(response.body)).not.toMatch(/hash|password/i);
    const pair = cookieFrom(response) as string;
    expect(pair).toBeDefined();
    const row = env.sessions.get(sha256(tokenOfCookie(pair)));
    expect(row?.userId).toBe(env.userByEmail(email)?.id);
    expect(row?.expiresAt.getTime()).toBe(
      startTime.getTime() + 30 * 24 * 60 * MINUTE,
    );
  });

  it('a seeded account (verified when it was created) logs in without any verification link', async () => {
    const env = createTestEnv();
    await env.addUser({
      email: 'admin@example.com',
      password: 'change-me-admin',
      verified: true,
      role: 'admin',
    });
    const response = await env.post(path, {
      email: 'admin@example.com',
      password: 'change-me-admin',
    });
    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      user: { email: 'admin@example.com', role: 'admin' },
    });
    expect(env.sentEmails).toHaveLength(0);
  });

  it('trims and lowercases the email', async () => {
    const env = await setup();
    const response = await env.post(path, {
      email: '  USER@Example.com ',
      password,
    });
    expect(response.status).toBe(200);
  });

  it('every login gets a new token and a new session row', async () => {
    const env = await setup();
    const first = await env.post(path, { email, password });
    const second = await env.post(path, { email, password });
    expect(cookieFrom(first)).not.toBe(cookieFrom(second));
    expect(env.sessions.size).toBe(2);
  });

  it('works with real Argon2id', async () => {
    const env = await setup({ realPasswords: true });
    expect((await env.post(path, { email, password })).status).toBe(200);
    expect(
      (await env.post(path, { email, password: 'wrong password' })).status,
    ).toBe(401);
  });
});

describe('POST /api/auth/login: errors', () => {
  it('a wrong password: 401 invalid_credentials, no cookie, no session', async () => {
    const env = await setup();
    const response = await env.post(path, {
      email,
      password: 'wrong password',
    });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('invalid_credentials');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(env.sessions.size).toBe(0);
  });

  it('an unknown email gives exactly the same answer as a wrong password', async () => {
    const env = await setup();
    const wrongPassword = await env.post(path, {
      email,
      password: 'wrong password',
    });
    const unknownEmail = await env.post(path, {
      email: 'nobody@example.com',
      password: 'wrong password',
    });
    expect(unknownEmail.status).toBe(wrongPassword.status);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
  });

  it('an unknown email still verifies the password against a dummy hash (same work as for a known one)', async () => {
    const env = await setup();
    await env.post(path, { email, password: 'wrong password' });
    await env.post(path, {
      email: 'nobody@example.com',
      password: 'wrong password',
    });

    expect(env.verifyCalls).toHaveLength(2);
    expect(env.verifyCalls[0]).toBe(hashOf(password));
    expect(env.verifyCalls[1]).toMatch(/^hash\(dummy/);
    expect(env.verifyCalls[1]).not.toBe(env.verifyCalls[0]);
  });

  it('a wrong password for an Unverified account: the generic 401, not "not verified"', async () => {
    const env = await setup();
    const response = await env.post(path, {
      email: newEmail,
      password: 'wrong password',
    });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('invalid_credentials');
  });

  it('the correct password for an Unverified account: 403 email_not_verified, no cookie, no session', async () => {
    const env = await setup();
    const response = await env.post(path, { email: newEmail, password });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('email_not_verified');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(env.sessions.size).toBe(0);
  });

  it.each([
    ['a missing email', { password }, { email: 'required' }],
    [
      'an email that is not an email',
      { email: 'nope', password },
      { email: 'invalid_email' },
    ],
    ['a missing password', { email }, { password: 'required' }],
    ['an empty password', { email, password: '' }, { password: 'required' }],
    [
      'a password over 128 characters',
      { email, password: 'a'.repeat(129) },
      { password: 'too_long' },
    ],
  ])('rejects %s with 400 validation_error', async (_name, body, fields) => {
    const env = await setup();
    const response = await env.post(path, body);
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(response.body.error.fields).toEqual(fields);
    expect(env.sessions.size).toBe(0);
  });

  it('never returns a stack trace or the password hash', async () => {
    const env = await setup();
    const response = await env.post(path, {
      email,
      password: 'wrong password',
    });
    expect(JSON.stringify(response.body)).not.toMatch(/hash\(|stack|at .*\.ts/);
  });
});

describe('POST /api/auth/login: limits (5 failed, 3 not verified per 15 minutes, per IP + email)', () => {
  const wrong = { email, password: 'wrong password' };
  const unverifiedLogin = { email: newEmail, password };

  async function codes(
    env: Awaited<ReturnType<typeof setup>>,
    bodies: object[],
    ip = ipA,
  ) {
    const result: string[] = [];
    for (const body of bodies) {
      const response = await env.post(path, body, { ip });
      result.push(
        response.status === 200 ? 'ok' : (response.body.error.code as string),
      );
    }
    return result;
  }

  it('5 failed attempts are answered normally, the 6th is refused with 429 too_many_attempts even with the correct password', async () => {
    const env = await setup({ limits: rateLimits });
    expect(await codes(env, [wrong, wrong, wrong, wrong, wrong])).toEqual(
      Array(5).fill('invalid_credentials'),
    );

    const refused = await env.post(path, { email, password }, { ip: ipA });
    expect(refused.status).toBe(429);
    expect(refused.body.error.code).toBe('too_many_attempts');
    expect(refused.headers['set-cookie']).toBeUndefined();
    expect(env.sessions.size).toBe(0);
  });

  it('is checked normally again after the 15-minute window', async () => {
    const env = await setup({ limits: rateLimits });
    await codes(env, [wrong, wrong, wrong, wrong, wrong]);

    advance(14 * MINUTE);
    expect((await env.post(path, { email, password })).status).toBe(429);

    advance(MINUTE + SECOND);
    expect((await env.post(path, { email, password })).status).toBe(200);
  });

  it('3 "not verified" refusals, then the 4th is refused with 429', async () => {
    const env = await setup({ limits: rateLimits });
    expect(
      await codes(env, [unverifiedLogin, unverifiedLogin, unverifiedLogin]),
    ).toEqual(Array(3).fill('email_not_verified'));
    expect(await codes(env, [unverifiedLogin])).toEqual(['too_many_attempts']);
  });

  it('2 "not verified" refusals, then the correct password still answers email_not_verified (not 429)', async () => {
    const env = await setup({ limits: rateLimits });
    expect(await codes(env, [unverifiedLogin, unverifiedLogin])).toEqual([
      'email_not_verified',
      'email_not_verified',
    ]);
    expect(await codes(env, [unverifiedLogin])).toEqual(['email_not_verified']);
  });

  it('3 wrong passwords + 2 "not verified" = 5 failed attempts: the 6th is refused', async () => {
    const env = await setup({ limits: rateLimits });
    const wrongForUnverified = { email: newEmail, password: 'wrong password' };
    expect(
      await codes(env, [
        wrongForUnverified,
        wrongForUnverified,
        wrongForUnverified,
      ]),
    ).toEqual(Array(3).fill('invalid_credentials'));
    expect(await codes(env, [unverifiedLogin, unverifiedLogin])).toEqual([
      'email_not_verified',
      'email_not_verified',
    ]);
    expect(await codes(env, [unverifiedLogin])).toEqual(['too_many_attempts']);
  });

  it('a successful login is not counted: 4 failures, a success, then the 5th failure is still answered', async () => {
    const env = await setup({ limits: rateLimits });
    await codes(env, [wrong, wrong, wrong, wrong]);
    expect(await codes(env, [{ email, password }])).toEqual(['ok']);
    expect(await codes(env, [wrong])).toEqual(['invalid_credentials']);
    expect(await codes(env, [wrong])).toEqual(['too_many_attempts']);
  });

  it('an invalid request (400) is not counted', async () => {
    const env = await setup({ limits: rateLimits });
    await codes(env, [
      { email, password: '' },
      { email, password: '' },
      { email, password: '' },
      { email, password: '' },
      { email, password: '' },
      { email, password: '' },
    ]);
    expect(await codes(env, [wrong])).toEqual(['invalid_credentials']);
  });

  it('counts per IP and email: another IP or another email has its own counters', async () => {
    const env = await setup({ limits: rateLimits });
    await codes(env, [wrong, wrong, wrong, wrong, wrong]);
    expect(await codes(env, [wrong])).toEqual(['too_many_attempts']);

    expect(await codes(env, [wrong], ipB)).toEqual(['invalid_credentials']);
    expect(await codes(env, [{ email: newEmail, password }])).toEqual([
      'email_not_verified',
    ]);
    expect(
      await codes(env, [{ email: ' USER@example.com', password }]),
    ).toEqual(['too_many_attempts']);
  });

  it('counts a wrong password for an unknown email too (no way to tell which emails exist)', async () => {
    const env = await setup({ limits: rateLimits });
    const unknown = { email: 'nobody@example.com', password: 'wrong password' };
    await codes(env, [unknown, unknown, unknown, unknown, unknown]);
    expect(await codes(env, [unknown])).toEqual(['too_many_attempts']);
  });
});
