import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../http/errors.ts';
import { createGemini, type GeminiConfig } from './gemini.ts';

const config: GeminiConfig = {
  apiKey: 'fake-gemini-key',
  model: 'gemini-test',
};
const schema = { type: 'OBJECT' };

function fakeFetch(answer: () => Promise<Response>) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fetchFn: typeof fetch = (input, init) => {
    calls.push({ url: String(input), init });
    return answer();
  };
  return { calls, fetchFn };
}

const json = (body: unknown, status = 200) =>
  Promise.resolve(Response.json(body, { status }));

const answerWith = (text: string, finishReason = 'STOP') =>
  json({ candidates: [{ finishReason, content: { parts: [{ text }] } }] });

async function failure(answer: () => Promise<Response>): Promise<AppError> {
  const { fetchFn } = fakeFetch(answer);
  try {
    await createGemini({ config, fetchFn }).generateJson(
      'system',
      'secret user text',
      schema,
    );
  } catch (caught) {
    return caught as AppError;
  }
  throw new Error('generateJson did not fail');
}

let logged: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  logged.mockRestore();
});

describe('createGemini', () => {
  it('sends the texts, the schema and the key to the model', async () => {
    const { calls, fetchFn } = fakeFetch(() => answerWith('{}'));

    await createGemini({ config, fetchFn }).generateJson(
      'system text',
      'user text',
      schema,
    );

    expect(calls[0]?.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent',
    );
    expect(calls[0]?.init?.method).toBe('POST');
    expect(calls[0]?.init?.headers).toEqual({
      'content-type': 'application/json',
      'x-goog-api-key': 'fake-gemini-key',
    });
    expect(calls[0]?.init?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({
      systemInstruction: { parts: [{ text: 'system text' }] },
      contents: [{ role: 'user', parts: [{ text: 'user text' }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: schema,
        maxOutputTokens: 32768,
        thinkingConfig: { thinkingBudget: 0 },
      },
    });
  });

  it('returns the JSON from the answer text, joined from all parts', async () => {
    const { fetchFn } = fakeFetch(() =>
      json({
        candidates: [
          {
            finishReason: 'STOP',
            content: { parts: [{ text: '{"items":' }, { text: '[1]}' }] },
          },
        ],
      }),
    );

    await expect(
      createGemini({ config, fetchFn }).generateJson('s', 'u', schema),
    ).resolves.toEqual({ items: [1] });
  });

  it('answers ai_unavailable when the quota is used up', async () => {
    const error = await failure(() => json({ error: 'quota' }, 429));

    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe('ai_unavailable');
  });

  it.each([
    ['an HTTP error', () => json({ error: 'x' }, 500)],
    ['an answer that is not JSON', () => Promise.resolve(new Response('no'))],
    ['an unknown shape', () => json({ candidates: 'x' })],
    [
      'a blocked text',
      () => json({ promptFeedback: { blockReason: 'SAFETY' } }),
    ],
    ['no candidate', () => json({ candidates: [] })],
    ['a cut answer', () => answerWith('{"items":', 'MAX_TOKENS')],
    ['a missing finish reason', () => json({ candidates: [{}] })],
    ['answer text that is not JSON', () => answerWith('not json')],
    ['a network error', () => Promise.reject(new TypeError('offline'))],
  ])('answers ai_failed on %s', async (_name, answer) => {
    const error = await failure(answer);

    expect(error).toBeInstanceOf(AppError);
    expect(error.code).toBe('ai_failed');
  });

  it('answers ai_failed on a timeout', async () => {
    const error = await failure(() => {
      const timeout = new Error('slow');
      timeout.name = 'TimeoutError';
      return Promise.reject(timeout);
    });

    expect(error.code).toBe('ai_failed');
    expect(logged).toHaveBeenCalledWith('AI request failed: timeout');
  });

  it('logs only fixed reasons, never the key or the text', async () => {
    await failure(() => json({ promptFeedback: { blockReason: 'x <b>' } }));
    await failure(() => json({ error: 'x' }, 500));
    const error = await failure(() => answerWith('not json'));

    const output = logged.mock.calls.flat().join('\n');
    expect(output).toContain('an unknown reason');
    expect(output).toContain('HTTP 500');
    expect(output).not.toContain('fake-gemini-key');
    expect(output).not.toContain('secret user text');
    expect(error.message).not.toContain('fake-gemini-key');
  });
});
