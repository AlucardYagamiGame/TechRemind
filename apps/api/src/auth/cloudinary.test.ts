import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AppError } from '../http/errors.ts';
import {
  createCloudinary,
  signCloudinaryParams,
  type CloudinaryConfig,
} from './cloudinary.ts';

const config: CloudinaryConfig = {
  cloudName: 'demo-cloud',
  apiKey: '123456',
  apiSecret: 'secret',
  uploadPreset: 'avatars',
};
const now = () => new Date('2026-12-16T10:00:00Z');
const unixNow = Math.floor(now().getTime() / 1000);

function fakeFetch(answer: () => Promise<Response>) {
  const calls: { url: string; body: URLSearchParams }[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    calls.push({ url: String(input), body: init?.body as URLSearchParams });
    return answer();
  };
  return { calls, fetchFn };
}

describe('signCloudinaryParams', () => {
  it('signs the sorted parameters with the secret using SHA-1', () => {
    const expected = createHash('sha1')
      .update('a=1&b=2&c=3secret')
      .digest('hex');

    expect(signCloudinaryParams({ c: 3, a: 1, b: 2 }, 'secret')).toBe(expected);
  });
});

describe('signUpload', () => {
  it('signs a fixed public id for the User', () => {
    const upload = createCloudinary({ config, now }).signUpload('user-1');

    expect(upload).toMatchObject({
      cloudName: 'demo-cloud',
      apiKey: '123456',
      uploadPreset: 'avatars',
      publicId: 'avatars/user-1',
      timestamp: unixNow,
      overwrite: 'true',
      invalidate: 'true',
    });
    expect(upload.signature).toBe(
      signCloudinaryParams(
        {
          invalidate: 'true',
          overwrite: 'true',
          public_id: 'avatars/user-1',
          timestamp: unixNow,
          upload_preset: 'avatars',
        },
        'secret',
      ),
    );
  });

  it('never includes the secret in the answer', () => {
    const upload = createCloudinary({ config, now }).signUpload('user-1');

    expect(JSON.stringify(upload)).not.toContain('secret');
  });
});

describe('avatarUrl', () => {
  it('builds the delivery URL from the cloud name, version and public id', () => {
    expect(createCloudinary({ config }).avatarUrl('user-1', 1765879200)).toBe(
      'https://res.cloudinary.com/demo-cloud/image/upload/v1765879200/avatars/user-1',
    );
  });
});

describe('destroyAvatar', () => {
  const json = (body: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));

  it('sends a signed destroy request for the public id of the User', async () => {
    const { calls, fetchFn } = fakeFetch(() => json({ result: 'ok' }));

    await createCloudinary({ config, now, fetchFn }).destroyAvatar('user-1');

    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(
      'https://api.cloudinary.com/v1_1/demo-cloud/image/destroy',
    );
    const body = calls[0]?.body;
    expect(body?.get('public_id')).toBe('avatars/user-1');
    expect(body?.get('api_key')).toBe('123456');
    expect(body?.get('timestamp')).toBe(String(unixNow));
    expect(body?.get('signature')).toBe(
      signCloudinaryParams(
        { invalidate: 'true', public_id: 'avatars/user-1', timestamp: unixNow },
        'secret',
      ),
    );
    expect(body?.get('api_secret')).toBeNull();
  });

  it('treats a missing file as deleted', async () => {
    const { fetchFn } = fakeFetch(() => json({ result: 'not found' }));

    await expect(
      createCloudinary({ config, now, fetchFn }).destroyAvatar('user-1'),
    ).resolves.toBeUndefined();
  });

  it.each([
    ['an HTTP error', () => json({ error: 'x' }, 500)],
    ['an answer that is not JSON', () => Promise.resolve(new Response('no'))],
    ['an unknown shape', () => json({ wrong: true })],
    ['another result', () => json({ result: 'error' })],
    ['a network error', () => Promise.reject(new TypeError('offline'))],
  ])('fails with avatar_unavailable on %s', async (_name, answer) => {
    const { fetchFn } = fakeFetch(answer);
    const error = await createCloudinary({ config, now, fetchFn })
      .destroyAvatar('user-1')
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).code).toBe('avatar_unavailable');
  });

  it('fails with avatar_unavailable on a timeout', async () => {
    const { fetchFn } = fakeFetch(() => {
      const error = new Error('slow');
      error.name = 'TimeoutError';
      return Promise.reject(error);
    });
    const error = await createCloudinary({ config, now, fetchFn })
      .destroyAvatar('user-1')
      .catch((caught: unknown) => caught);

    expect((error as AppError).code).toBe('avatar_unavailable');
  });
});
