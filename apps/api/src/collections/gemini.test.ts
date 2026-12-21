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
