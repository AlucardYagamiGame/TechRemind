import { describe, expect, it, vi } from 'vitest';
import {
  cloudinaryTestConfig,
  cookieFrom,
  createTestEnv,
  signCloudinaryParamsForTest,
  type TestEnv,
} from '../test-support/auth-env.ts';

const email = 'user@example.com';
const password = 'correct horse';

async function loggedIn(options: Parameters<typeof createTestEnv>[0] = {}) {
  const env = createTestEnv(options);
  const user = await env.addUser({ email, password, verified: true });
  const login = await env.post('/api/auth/login', { email, password });
  return { env, user, cookie: cookieFrom(login) as string };
}

const ownUrl = (user: { id: string }, version: number) =>
  `https://res.cloudinary.com/${cloudinaryTestConfig.cloudName}/image/upload/v${version}/avatars/${user.id}`;

async function guestStatus(
  call: (env: TestEnv) => Promise<{ status: number }>,
) {
  return (await call(createTestEnv())).status;
}

describe('avatar endpoints: who may call them', () => {
  it.each([
    ['POST /sign', (env: TestEnv) => env.post('/api/profile/avatar/sign')],
    ['PUT /', (env: TestEnv) => env.put('/api/profile/avatar', { version: 1 })],
    ['DELETE /', (env: TestEnv) => env.del('/api/profile/avatar')],
  ])('refuses a Guest on %s with 401', async (_name, call) => {
    expect(await guestStatus(call)).toBe(401);
  });
});

describe('POST /api/profile/avatar/sign', () => {
  it('returns the signed upload parameters for the User', async () => {
    const { env, user, cookie } = await loggedIn();

    const response = await env.post('/api/profile/avatar/sign', undefined, {
      cookie,
    });

    expect(response.status).toBe(200);
    expect(response.body.upload).toMatchObject({
      cloudName: cloudinaryTestConfig.cloudName,
      apiKey: cloudinaryTestConfig.apiKey,
      uploadPreset: cloudinaryTestConfig.uploadPreset,
      publicId: `avatars/${user.id}`,
      overwrite: 'true',
      invalidate: 'true',
    });
    expect(response.body.upload.signature).toBe(
      signCloudinaryParamsForTest({
        invalidate: 'true',
        overwrite: 'true',
        public_id: `avatars/${user.id}`,
        timestamp: response.body.upload.timestamp,
        upload_preset: cloudinaryTestConfig.uploadPreset,
      }),
    );
    expect(JSON.stringify(response.body)).not.toContain(
      cloudinaryTestConfig.apiSecret,
    );
  });

  it('answers 503 avatar_unavailable when Cloudinary is not configured', async () => {
    const { env, cookie } = await loggedIn({ cloudinary: false });

    const response = await env.post('/api/profile/avatar/sign', undefined, {
      cookie,
    });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('avatar_unavailable');
  });
});

describe('PUT /api/profile/avatar', () => {
  it('stores a URL that the server builds itself from the version', async () => {
    const { env, user, cookie } = await loggedIn();

    const response = await env.put(
      '/api/profile/avatar',
      { version: 1765879200 },
      { cookie },
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ avatarUrl: ownUrl(user, 1765879200) });
    expect(env.userByEmail(email)?.avatarUrl).toBe(ownUrl(user, 1765879200));
  });

  it('shows the avatar in /api/auth/me and after login', async () => {
    const { env, user, cookie } = await loggedIn();
    await env.put('/api/profile/avatar', { version: 5 }, { cookie });

    const me = await env.get('/api/auth/me', { cookie });
    const login = await env.post('/api/auth/login', { email, password });

    expect(me.body.user.avatarUrl).toBe(ownUrl(user, 5));
    expect(login.body.user.avatarUrl).toBe(ownUrl(user, 5));
  });

  it('shows avatarUrl null for a User without a photo', async () => {
    const { env, cookie } = await loggedIn();

    const me = await env.get('/api/auth/me', { cookie });

    expect(me.body.user.avatarUrl).toBeNull();
  });

  it.each([
    ['no body', undefined],
    ['a missing version', {}],
    ['a text version', { version: 'abc' }],
    ['a version with a URL', { version: 'https://evil.example/a.png' }],
    ['zero', { version: 0 }],
    ['a negative number', { version: -1 }],
    ['a fraction', { version: 1.5 }],
    ['a too large number', { version: 1e15 }],
  ])('rejects %s with 400 and keeps the old avatar', async (_name, body) => {
    const { env, cookie } = await loggedIn();

    const response = await env.put('/api/profile/avatar', body, { cookie });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('validation_error');
    expect(env.userByEmail(email)?.avatarUrl).toBeNull();
  });

  it('answers 503 avatar_unavailable when Cloudinary is not configured', async () => {
    const { env, cookie } = await loggedIn({ cloudinary: false });

    const response = await env.put(
      '/api/profile/avatar',
      { version: 1 },
      { cookie },
    );

    expect(response.status).toBe(503);
    expect(env.userByEmail(email)?.avatarUrl).toBeNull();
  });
});

describe('DELETE /api/profile/avatar', () => {
  it('deletes the file in Cloudinary and clears the stored URL', async () => {
    const { env, user, cookie } = await loggedIn();
    await env.put('/api/profile/avatar', { version: 5 }, { cookie });

    const response = await env.del('/api/profile/avatar', { cookie });

    expect(response.status).toBe(204);
    expect(env.userByEmail(email)?.avatarUrl).toBeNull();
    expect(env.cloudinaryRequests).toHaveLength(1);
    expect(env.cloudinaryRequests[0]?.body.get('public_id')).toBe(
      `avatars/${user.id}`,
    );
  });

  it('keeps the stored URL when Cloudinary fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { env, user, cookie } = await loggedIn();
    await env.put('/api/profile/avatar', { version: 5 }, { cookie });
    env.cloudinaryAnswer.status = 500;

    const response = await env.del('/api/profile/avatar', { cookie });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('avatar_unavailable');
    expect(env.userByEmail(email)?.avatarUrl).toBe(ownUrl(user, 5));
  });

  it('answers 503 avatar_unavailable when Cloudinary is not configured', async () => {
    const { env, cookie } = await loggedIn({ cloudinary: false });

    const response = await env.del('/api/profile/avatar', { cookie });

    expect(response.status).toBe(503);
    expect(env.cloudinaryRequests).toHaveLength(0);
  });
});

describe('avatars of different Users', () => {
  it('a User changes only their own avatar', async () => {
    const { env, user, cookie } = await loggedIn();
    const other = await env.addUser({
      email: 'other@example.com',
      password,
      verified: true,
    });

    await env.put('/api/profile/avatar', { version: 7 }, { cookie });

    expect(env.userByEmail(email)?.avatarUrl).toBe(ownUrl(user, 7));
    expect(other.avatarUrl).toBeNull();
  });
});
