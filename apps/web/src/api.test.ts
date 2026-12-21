import { describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  createSession,
  login,
  saveProgress,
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
});
