import { z } from 'zod';
import { AppError } from '../http/errors.ts';

const defaultTimeoutMs = 60_000;
const maxOutputTokens = 32_768;
const apiBaseUrl = 'https://generativelanguage.googleapis.com/v1beta/models';

export interface GeminiConfig {
  apiKey: string;
  model: string;
}

export interface Gemini {
  generateJson(
    systemText: string,
    userText: string,
    responseSchema: object,
  ): Promise<unknown>;
}

export interface GeminiOptions {
  config: GeminiConfig;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

const answerSchema = z.object({
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  candidates: z
    .array(
      z.object({
        finishReason: z.string().optional(),
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.string().optional() }))
              .optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

const safeReason = (value: string) =>
  /^[A-Z_]{1,40}$/.test(value) ? value : 'an unknown reason';

function failed(reason: string): AppError {
  console.error(`AI request failed: ${reason}`);
  return new AppError('ai_failed', 'AI could not fix the text');
}

function unavailable(reason: string): AppError {
  console.error(`AI unavailable: ${reason}`);
  return new AppError('ai_unavailable', 'AI is not available right now');
}

export function createGemini(options: GeminiOptions): Gemini {
  const { config, timeoutMs = defaultTimeoutMs, fetchFn = fetch } = options;

  return {
    async generateJson(systemText, userText, responseSchema) {
      let response: Response;
      try {
        response = await fetchFn(
          `${apiBaseUrl}/${config.model}:generateContent`,
          {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              'x-goog-api-key': config.apiKey,
            },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemText }] },
              contents: [{ role: 'user', parts: [{ text: userText }] }],
              generationConfig: {
                temperature: 0,
                responseMimeType: 'application/json',
                responseSchema,
                maxOutputTokens,
                thinkingConfig: { thinkingBudget: 0 },
              },
            }),
            signal: AbortSignal.timeout(timeoutMs),
          },
        );
      } catch (error) {
        const timedOut =
          error instanceof Error && error.name === 'TimeoutError';
        throw failed(timedOut ? 'timeout' : 'network error');
      }

      if (response.status < 200 || response.status > 299) {
        await response.body?.cancel().catch(() => undefined);
        if (response.status === 429) throw unavailable('quota exceeded');
        throw failed(`Gemini answered HTTP ${response.status}`);
      }

      let answer: unknown;
      try {
        answer = await response.json();
      } catch {
        throw failed('the answer is not JSON');
      }
      const parsed = answerSchema.safeParse(answer);
      if (!parsed.success) throw failed('the answer has an unknown shape');

      const blockReason = parsed.data.promptFeedback?.blockReason;
      if (blockReason)
        throw failed(`the text was blocked: ${safeReason(blockReason)}`);
      const candidate = parsed.data.candidates?.[0];
      if (!candidate) throw failed('the answer has no candidate');
      if (candidate.finishReason !== 'STOP')
        throw failed(
          `the answer stopped: ${safeReason(candidate.finishReason ?? '')}`,
        );

      const text = (candidate.content?.parts ?? [])
        .map((part) => part.text ?? '')
        .join('');
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw failed('the answer text is not JSON');
      }
    },
  };
}
