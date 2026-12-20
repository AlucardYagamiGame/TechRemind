import { AppError } from '../http/errors.ts';

export type TranslationLanguage = 'uk' | 'en';

export interface Translator {
  translate(
    markups: readonly string[],
    from: TranslationLanguage,
    to: TranslationLanguage,
  ): Promise<string[]>;
}

export interface TranslatorOptions {
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

export const defaultTranslatorTimeoutMs = 30_000;

export function translationFailed(reason: string): AppError {
  console.error(`Translation failed: ${reason}`);
  return new AppError('translation_failed', 'Translation failed');
}

export function translationUnavailable(reason: string): AppError {
  console.error(`Translation unavailable: ${reason}`);
  return new AppError(
    'translation_unavailable',
    'Translation is not available right now',
  );
}

export function failureForStatus(service: string, status: number): AppError {
  const reason = `${service} answered HTTP ${status}`;
  return status === 403 || status === 429 || status === 456 || status >= 500
    ? translationUnavailable(reason)
    : translationFailed(reason);
}

export async function send(
  service: string,
  call: () => Promise<Response>,
): Promise<unknown> {
  let response: Response;
  try {
    response = await call();
  } catch (error) {
    const timedOut = error instanceof Error && error.name === 'TimeoutError';
    throw translationUnavailable(
      `${service} ${timedOut ? 'timeout' : 'network error'}`,
    );
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw failureForStatus(service, response.status);
  }
  try {
    return await response.json();
  } catch {
    throw translationFailed(`the ${service} answer is not JSON`);
  }
}

export function batches(
  markups: readonly string[],
  maxItems: number,
  maxChars: number,
): string[][] {
  const result: string[][] = [];
  let current: string[] = [];
  let chars = 0;
  for (const markup of markups) {
    if (
      current.length > 0 &&
      (current.length === maxItems || chars + markup.length > maxChars)
    ) {
      result.push(current);
      current = [];
      chars = 0;
    }
    current.push(markup);
    chars += markup.length;
  }
  if (current.length > 0) result.push(current);
  return result;
}
