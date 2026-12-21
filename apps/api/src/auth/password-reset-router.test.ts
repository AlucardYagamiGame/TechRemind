import { describe, expect, it } from 'vitest';
import {
  cookieFrom,
  createTestEnv,
  hashOf,
  tokenOfCookie,
  type TestEnv,
} from '../test-support/auth-env.ts';
import { hashToken } from './token.ts';

const email = 'user@example.com';
const requestPath = '/api/auth/password-reset/request-code';
const checkPath = '/api/auth/password-reset/check-code';
const completePath = '/api/auth/password-reset/complete';

async function requestReset(env: TestEnv, address = email) {
  const response = await env.post(requestPath, {
    email: address,
    language: 'en',
  });
  return { response, attemptId: response.body.attemptId as string };
}

describe('password reset', () => {
  it('sets a new password with the emailed code, logs in and ends other sessions', async () => {
    const env = createTestEnv();
    const user = await env.addUser({
      email,
      password: 'old-password',
      verified: true,
    });
    env.sessions.set('old-session', {
      id: 'old-session',
      userId: user.id,
      expiresAt: new Date('2027-01-01T00:00:00Z'),
    });
    const { attemptId } = await requestReset(env);
    const code = env.codeOfEmail();

    expect((await env.post(checkPath, { attemptId, code })).status).toBe(204);
    const done = await env.post(completePath, {
      attemptId,
      code,
      password: 'new-password',
    });

    expect(done.status).toBe(200);
    expect(done.body.user.email).toBe(email);
    expect(env.userByEmail(email)?.passwordHash).toBe(hashOf('new-password'));
    expect(env.sessions.has('old-session')).toBe(false);
    const cookie = cookieFrom(done);
    expect(cookie).toBeDefined();
    expect(env.sessions.has(hashToken(tokenOfCookie(cookie as string)))).toBe(
      true,
    );
  });

  it('answers the same for an unknown email and sends nothing', async () => {
    const env = createTestEnv();
    const { response } = await requestReset(env, 'nobody@example.com');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ attemptId: expect.any(String) });
    expect(env.sentEmails).toHaveLength(0);
  });

  it('does not reset the password of an unverified account', async () => {
    const env = createTestEnv();
    await env.addUser({ email, password: 'old-password', verified: false });
    await requestReset(env);

    expect(env.sentEmails).toHaveLength(0);
  });

  it('refuses a wrong code and keeps the old password', async () => {
    const env = createTestEnv();
    await env.addUser({ email, password: 'old-password', verified: true });
    const { attemptId } = await requestReset(env);
    const code = env.codeOfEmail();
    const wrong = code === '000000' ? '000001' : '000000';

    const done = await env.post(completePath, {
      attemptId,
      code: wrong,
      password: 'new-password',
    });

    expect(done.status).toBe(400);
    expect(done.body.error.code).toBe('invalid_or_expired_code');
    expect(env.userByEmail(email)?.passwordHash).toBe(hashOf('old-password'));
  });

  it('does not accept a registration code and refuses a used code', async () => {
    const env = createTestEnv();
    await env.addUser({ email, password: 'old-password', verified: true });
    const registration = await env.post('/api/auth/register/request-code', {
      email: 'new@example.com',
      language: 'en',
    });
    const registrationCode = env.codeOfEmail();
    const crossed = await env.post(completePath, {
      attemptId: registration.body.attemptId,
      code: registrationCode,
      password: 'new-password',
    });
    expect(crossed.status).toBe(400);

    const { attemptId } = await requestReset(env);
    const code = env.codeOfEmail();
    const body = { attemptId, code, password: 'new-password' };
    expect((await env.post(completePath, body)).status).toBe(200);
    expect((await env.post(completePath, body)).status).toBe(400);
  });
});
