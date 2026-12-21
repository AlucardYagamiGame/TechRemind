import { z } from 'zod';
import { AppError } from '../http/errors.ts';

export const turnstileVerifyUrl =
  'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const defaultTimeoutMs = 5_000;
const maxTokenLength = 2048;
const serverSideErrorCodes = new Set([
  'missing-input-secret',
  'invalid-input-secret',
  'bad-request',
  'internal-error',
]);
const knownErrorCodes = new Set([
  ...serverSideErrorCodes,
  'missing-input-response',
  'invalid-input-response',
  'timeout-or-duplicate',
]);

const verifyAnswerSchema = z.object({
  success: z.boolean(),
  'error-codes': z.array(z.string()).optional(),
});

export type HumanVerifier = (
  token: string | undefined,
  ip: string | undefined,
) => Promise<void>;

export interface TurnstileOptions {
  secret: string | undefined;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

const failed = () => new AppError('captcha_failed', 'The human check failed');

function unavailable(reason: string): AppError {
  console.error(`Human check unavailable: ${reason}`);
  return new AppError(
    'captcha_unavailable',
    'The human check is not available right now',
  );
}

function safeCodes(codes: string[]): string {
  return codes.filter((code) => knownErrorCodes.has(code)).join(',');
}

export function createTurnstileVerifier(
  options: TurnstileOptions,
): HumanVerifier {
  const { secret, timeoutMs = defaultTimeoutMs, fetchFn = fetch } = options;

  return async (token, ip) => {
    if (!secret) throw unavailable('TURNSTILE_SECRET_KEY is not set');
    if (!token || token.length > maxTokenLength) throw failed();

    let response: Response;
    try {
      response = await fetchFn(turnstileVerifyUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          secret,
          response: token,
          ...(ip ? { remoteip: ip } : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw unavailable(timedOut ? 'timeout' : 'network error');
    }

    if (response.status < 200 || response.status > 299) {
      await response.body?.cancel().catch(() => undefined);
      throw unavailable(`Cloudflare answered HTTP ${response.status}`);
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw unavailable('the answer is not JSON');
    }
    const answer = verifyAnswerSchema.safeParse(body);
    if (!answer.success) throw unavailable('the answer has an unknown shape');
    if (answer.data.success) return;

    const codes = answer.data['error-codes'] ?? [];
    if (codes.some((code) => serverSideErrorCodes.has(code))) {
      throw unavailable(`error codes ${safeCodes(codes)}`);
    }
    throw failed();
  };
}
