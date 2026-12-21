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

  it('is unavailable without a secret and does not call Cloudflare', async () => {
    const fetchFn = vi.fn<typeof fetch>(() => answer(200, { success: true }));
    const verify = createTurnstileVerifier({ secret: undefined, fetchFn });

    expect(await codeOf(verify(token, undefined))).toBe('captcha_unavailable');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('leaves out remoteip when the IP is unknown', async () => {
    const fetchFn = vi.fn<typeof fetch>(() => answer(200, { success: true }));
    await verifierWith(fetchFn)(token, undefined);
    const init = fetchFn.mock.calls[0]?.[1];
    expect(JSON.parse(String(init?.body))).toEqual({
      secret,
      response: token,
    });
  });

  it('refuses a missing, empty or too long token without calling Cloudflare', async () => {
    const fetchFn = vi.fn<typeof fetch>(() => answer(200, { success: true }));
    const verify = verifierWith(fetchFn);
    expect(await codeOf(verify(undefined, '203.0.113.5'))).toBe(
      'captcha_failed',
    );
    expect(await codeOf(verify('', '203.0.113.5'))).toBe('captcha_failed');
    expect(await codeOf(verify('x'.repeat(2049), '203.0.113.5'))).toBe(
      'captcha_failed',
    );
    expect(fetchFn).not.toHaveBeenCalled();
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

  it('answers 503 captcha_unavailable when the secret is rejected or Cloudflare has an internal error', async () => {
    for (const code of [
      'invalid-input-secret',
      'missing-input-secret',
      'bad-request',
      'internal-error',
    ]) {
      const verify = verifierWith(() =>
        answer(200, { success: false, 'error-codes': [code] }),
      );
      const error = await verify(token, '203.0.113.5').catch(
        (caught: unknown) => caught,
      );
      expect((error as AppError).code).toBe('captcha_unavailable');
      expect((error as AppError).status).toBe(503);
    }
  });

  it('answers 503 captcha_unavailable for a non-2xx answer', async () => {
    const verify = verifierWith(() => answer(500, { success: true }));
    expect(await codeOf(verify(token, '203.0.113.5'))).toBe(
      'captcha_unavailable',
    );
    expect(errorLog).toHaveBeenCalledWith(
      'Human check unavailable: Cloudflare answered HTTP 500',
    );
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

  it('answers 503 captcha_unavailable for an answer that is not JSON or has another shape', async () => {
    expect(
      await codeOf(
        verifierWith(() => answer(200, '<html>oops</html>'))(token, undefined),
      ),
    ).toBe('captcha_unavailable');
    expect(
      await codeOf(
        verifierWith(() => answer(200, { ok: true }))(token, undefined),
      ),
    ).toBe('captcha_unavailable');
    expect(
      await codeOf(
        verifierWith(() => answer(200, { success: 'yes' }))(token, undefined),
      ),
    ).toBe('captcha_unavailable');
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
