import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDeepl } from './deepl.ts';

function fakeFetch(response: () => Response) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    calls.push({ url: String(input), init });
    return Promise.resolve(response());
  };
  return { calls, fetchFn };
}

let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  logged.mockRestore();
});

describe('createDeepl', () => {
  it('DeepL sends the texts to the free API and returns the translations', async () => {
    const { calls, fetchFn } = fakeFetch(() =>
      Response.json({ translations: [{ text: 'Привіт' }] }),
    );

    await expect(
      createDeepl({ apiKey: 'key:fx' }, { fetchFn }).translate(
        ['Hello'],
        'en',
        'uk',
      ),
    ).resolves.toEqual(['Привіт']);
    expect(calls[0]!.url).toBe('https://api-free.deepl.com/v2/translate');
    expect(new Headers(calls[0]!.init?.headers).get('authorization')).toBe(
      'DeepL-Auth-Key key:fx',
    );
    expect(JSON.parse(String(calls[0]!.init?.body))).toMatchObject({
      text: ['Hello'],
      source_lang: 'EN',
      target_lang: 'UK',
      tag_handling: 'xml',
    });
  });
});
