import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../http/errors.ts';
import { createTurnstileVerifier, turnstileVerifyUrl } from './turnstile.ts';

const secret = 'test-secret-value';
const token = 'a-valid-looking-token';

function answer(status: number, body: unknown) {
  return Promise.resolve(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
    }),
  );
}

function verifierWith(fetchFn: typeof fetch) {
  return createTurnstileVerifier({ secret, fetchFn });
}

let errorLog: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  errorLog.mockRestore();
});

async function codeOf(promise: Promise<void>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof AppError) return error.code;
    throw error;
  }
  return 'resolved';
}

describe('createTurnstileVerifier', () => {
  it('accepts a token that Cloudflare confirms and sends the secret, the token and the IP', async () => {
    const fetchFn = vi.fn<typeof fetch>(() => answer(200, { success: true }));
    await verifierWith(fetchFn)(token, '203.0.113.5');

    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe(turnstileVerifyUrl);
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      secret,
      response: token,
      remoteip: '203.0.113.5',
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('refuses with 400 captcha_failed when Cloudflare says success is false', async () => {
    for (const codes of [
      ['invalid-input-response'],
      ['timeout-or-duplicate'],
      ['missing-input-response'],
      [],
    ]) {
      const verify = verifierWith(() =>
        answer(200, { success: false, 'error-codes': codes }),
      );
      const error = await verify(token, '203.0.113.5').catch(
        (caught: unknown) => caught,
      );
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).code).toBe('captcha_failed');
      expect((error as AppError).status).toBe(400);
    }
  });

  it('answers 503 captcha_unavailable for a network error and a timeout', async () => {
    const network = verifierWith(() =>
      Promise.reject(new TypeError('fetch failed')),
    );
    expect(await codeOf(network(token, '203.0.113.5'))).toBe(
      'captcha_unavailable',
    );
    expect(errorLog).toHaveBeenLastCalledWith(
      'Human check unavailable: network error',
    );

    const timeout = verifierWith(() =>
      Promise.reject(new DOMException('timed out', 'TimeoutError')),
    );
    expect(await codeOf(timeout(token, '203.0.113.5'))).toBe(
      'captcha_unavailable',
    );
    expect(errorLog).toHaveBeenLastCalledWith(
      'Human check unavailable: timeout',
    );
  });

  it('never writes the secret or the token to the log', async () => {
    const failures = [
      verifierWith(() => answer(500, {})),
      verifierWith(() => Promise.reject(new Error(`boom ${secret} ${token}`))),
      verifierWith(() =>
        answer(200, {
          success: false,
          'error-codes': ['invalid-input-secret', `leak-${secret}`],
        }),
      ),
    ];
    for (const verify of failures) await codeOf(verify(token, '203.0.113.5'));

    const logged = JSON.stringify(errorLog.mock.calls);
    expect(logged).not.toContain(secret);
    expect(logged).not.toContain(token);
    expect(errorLog).toHaveBeenCalled();
  });
});
