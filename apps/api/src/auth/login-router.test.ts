import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rateLimits } from '../config/rate-limits.ts';
import {
  cookieFrom,
  createTestEnv,
  hashOf,
  ipA,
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
    expect(response.body).toEqual({
      user: { email, role: 'user', avatarUrl: null },
    });
    expect(JSON.stringify(response.body)).not.toMatch(/hash|password/i);
    const pair = cookieFrom(response) as string;
    expect(pair).toBeDefined();
    const row = env.sessions.get(sha256(tokenOfCookie(pair)));
    expect(row?.userId).toBe(env.userByEmail(email)?.id);
    expect(row?.expiresAt.getTime()).toBe(
      startTime.getTime() + 30 * 24 * 60 * MINUTE,
    );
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

  it('the correct password for an Unverified account: the same generic 401, no session', async () => {
    const env = await setup();
    const response = await env.post(path, { email: newEmail, password });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('invalid_credentials');
    expect(response.headers['set-cookie']).toBeUndefined();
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

describe('POST /api/auth/login: limits (5 failed per 15 minutes, per IP + email)', () => {
  const wrong = { email, password: 'wrong password' };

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
});
