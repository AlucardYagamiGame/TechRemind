import { describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  createSession,
  checkCode,
  completeRegistration,
  createCollection,
  deleteCollection,
  fetchCollections,
  login,
  logout,
  removeAvatar,
  renameCollection,
  requestCode,
  saveAvatar,
  saveProgress,
  signAvatarUpload,
  uploadAvatarFile,
} from './api.ts';

const json = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

const stubFetch = (response: Response) => {
  const fetchMock = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const credentials = { email: 'a@b.co', password: 'secret123' };

describe('api', () => {
  it('sends JSON and returns the answer', async () => {
    const fetchMock = stubFetch(
      json(200, { user: { email: 'a@b.co', role: 'user' } }),
    );

    await expect(login(credentials)).resolves.toEqual({
      user: { email: 'a@b.co', role: 'user' },
    });
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
  });

  it('turns an error answer into an ApiError with the code and Retry-After', async () => {
    stubFetch(
      json(
        429,
        { error: { code: 'too_many_attempts', message: 'x' } },
        { 'Retry-After': '120' },
      ),
    );

    const error = await login(credentials).catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      code: 'too_many_attempts',
      status: 429,
      retryAfterSeconds: 120,
    });
  });

  it('uses "unknown" for an answer that is not from the API', async () => {
    stubFetch(new Response('<html>Server error</html>', { status: 500 }));

    await expect(login(credentials)).rejects.toMatchObject({
      code: 'unknown',
      status: 500,
    });
  });

  it.each([502, 503, 504])(
    'uses "network_error" when a proxy answers %i for an unreachable server',
    async (status) => {
      stubFetch(new Response(null, { status }));

      await expect(login(credentials)).rejects.toMatchObject({
        code: 'network_error',
        status,
      });
    },
  );

  it('keeps the code of the API on a 503 it answered itself', async () => {
    stubFetch(
      json(503, { error: { code: 'email_daily_limit_reached', message: 'x' } }),
    );

    await expect(login(credentials)).rejects.toMatchObject({
      code: 'email_daily_limit_reached',
      status: 503,
    });
  });

  it('uses "network_error" when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
    );

    await expect(login(credentials)).rejects.toMatchObject({
      code: 'network_error',
      status: 0,
    });
  });

  it('logs out with a POST without a body', async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));

    await expect(logout()).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', {
      method: 'POST',
    });
  });

  it('creates a Session and returns its Questions', async () => {
    const fetchMock = stubFetch(json(200, { questions: [] }));
    const input = {
      mode: 'self_check' as const,
      topicSlugs: ['javascript'],
      count: 5,
    };

    await expect(createSession(input)).resolves.toEqual({ questions: [] });
    expect(fetchMock).toHaveBeenCalledWith('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
  });

  it('saves a status with a PUT', async () => {
    const fetchMock = stubFetch(json(200, {}));

    await expect(
      saveProgress('question-1', 'for_review'),
    ).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith('/api/progress/question-1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'for_review' }),
      signal: expect.any(AbortSignal),
    });
  });

  it('gives up saving a status after 10 seconds with "network_error"', async () => {
    const controller = new AbortController();
    const timeout = vi
      .spyOn(AbortSignal, 'timeout')
      .mockReturnValue(controller.signal);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_path: string, init: RequestInit) =>
          new Promise((_resolve, reject) =>
            init.signal?.addEventListener('abort', () =>
              reject(new Error('aborted')),
            ),
          ),
      ),
    );

    const saving = saveProgress('question-1', 'known');
    controller.abort();

    await expect(saving).rejects.toMatchObject({
      code: 'network_error',
      status: 0,
    });
    expect(timeout).toHaveBeenCalledWith(10_000);
    timeout.mockRestore();
  });
});

describe('registration requests', () => {
  it('posts to the three registration routes', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(json(200, { attemptId: 'attempt-1' })),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      requestCode({ email: 'a@b.co', language: 'en' }),
    ).resolves.toEqual({ attemptId: 'attempt-1' });
    await checkCode({ attemptId: 'attempt-1', code: '012345' });
    await completeRegistration({
      attemptId: 'attempt-1',
      code: '012345',
      password: 'secret123',
    });

    expect(fetchMock.mock.calls.map((call) => (call as unknown[])[0])).toEqual([
      '/api/auth/register/request-code',
      '/api/auth/register/check-code',
      '/api/auth/register/complete',
    ]);
  });
});

describe('profile photo requests', () => {
  const params = {
    cloudName: 'demo-cloud',
    apiKey: '123456',
    uploadPreset: 'avatars',
    publicId: 'avatars/u1',
    timestamp: 1765879200,
    signature: 'abc',
    overwrite: 'true' as const,
    invalidate: 'true' as const,
  };
  const file = new File(['x'], 'me.png', { type: 'image/png' });

  it('asks the server to sign an upload', async () => {
    const fetchMock = stubFetch(json(200, { upload: params }));

    await expect(signAvatarUpload()).resolves.toEqual({ upload: params });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/profile/avatar/sign',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('sends the file straight to Cloudinary with the signed fields', async () => {
    const fetchMock = stubFetch(json(200, { version: 42 }));

    await expect(uploadAvatarFile(file, params)).resolves.toBe(42);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.cloudinary.com/v1_1/demo-cloud/image/upload');
    const form = init.body as FormData;
    expect(form.get('file')).toBeInstanceOf(File);
    expect(form.get('api_key')).toBe('123456');
    expect(form.get('timestamp')).toBe('1765879200');
    expect(form.get('signature')).toBe('abc');
    expect(form.get('public_id')).toBe('avatars/u1');
    expect(form.get('upload_preset')).toBe('avatars');
    expect(form.get('overwrite')).toBe('true');
    expect(form.get('invalidate')).toBe('true');
  });

  it.each([
    [
      'refuses the file',
      () => json(400, { error: { message: 'x' } }),
      'avatar_unavailable',
    ],
    ['answers without a version', () => json(200, {}), 'unknown'],
    ['answers with text', () => new Response('no', { status: 200 }), 'unknown'],
  ])('Cloudinary %s', async (_name, answer, code) => {
    stubFetch(answer());

    await expect(uploadAvatarFile(file, params)).rejects.toMatchObject({
      code,
    });
  });

  it('uses "network_error" when Cloudinary cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

    await expect(uploadAvatarFile(file, params)).rejects.toMatchObject({
      code: 'network_error',
    });
  });

  it('saves the version with a PUT', async () => {
    const fetchMock = stubFetch(json(200, { avatarUrl: 'https://x/y' }));

    await expect(saveAvatar(7)).resolves.toEqual({ avatarUrl: 'https://x/y' });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/profile/avatar',
      expect.objectContaining({
        method: 'PUT',
        body: JSON.stringify({ version: 7 }),
      }),
    );
  });

  it('removes the photo with a DELETE', async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));

    await removeAvatar();

    expect(fetchMock).toHaveBeenCalledWith('/api/profile/avatar', {
      method: 'DELETE',
    });
  });

  it('keeps the code of the API when removing fails', async () => {
    stubFetch(
      json(503, { error: { code: 'avatar_unavailable', message: 'x' } }),
    );

    await expect(removeAvatar()).rejects.toMatchObject({
      code: 'avatar_unavailable',
      status: 503,
    });
    await expect(removeAvatar()).rejects.toBeInstanceOf(ApiError);
  });
});

describe('collections', () => {
  it('lists, creates, renames and deletes with the right requests', async () => {
    const fetchMock = stubFetch(json(200, { collections: [] }));

    await expect(fetchCollections()).resolves.toEqual({ collections: [] });
    expect(fetchMock).toHaveBeenLastCalledWith('/api/collections', {
      signal: undefined,
    });

    fetchMock.mockResolvedValue(json(201, { collection: { id: 'c-1' } }));
    await createCollection('JS');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/collections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'JS' }),
    });

    fetchMock.mockResolvedValue(json(200, { collection: { id: 'c-1' } }));
    await renameCollection('c-1', 'JavaScript');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/collections/c-1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'JavaScript' }),
    });

    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await deleteCollection('c-1');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/collections/c-1', {
      method: 'DELETE',
    });
  });

  it('turns a 409 into an ApiError with the code', async () => {
    stubFetch(json(409, { error: { code: 'title_taken', message: 'x' } }));
    const error = await createCollection('JS').catch(
      (thrown: unknown) => thrown,
    );
    expect(error).toMatchObject({ code: 'title_taken', status: 409 });
  });
});
