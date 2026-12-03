import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../http/errors.ts';
import {
  brevoSendUrl,
  createBrevoSender,
  createEmailSender,
  createLogOnlySender,
  type EmailMessage,
} from './send-email.ts';

const apiKey = 'xkeysib-fake-key-for-tests';
const token = 'secret-token-value';
const link = `https://techremind.example.com/verify-email?token=${token}`;
const message: EmailMessage = {
  to: 'user@example.com',
  subject: 'Confirm your email',
  text: `Open ${link}`,
  html: `<a href="${link}">Confirm</a>`,
};

type FetchArgs = Parameters<typeof fetch>;

function stubFetch(
  status: number,
  body: string | null = '{"messageId":"<1@example>"}',
) {
  return vi.fn<(...args: FetchArgs) => Promise<Response>>(() =>
    Promise.resolve(new Response(body, { status })),
  );
}

function sender(fetchFn: typeof fetch, timeoutMs?: number) {
  return createBrevoSender({
    apiKey,
    fromEmail: 'sender@example.com',
    fromName: 'TechRemind',
    fetchFn,
    ...(timeoutMs === undefined ? {} : { timeoutMs }),
  });
}

async function failureOf(promise: Promise<void>): Promise<AppError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    return error as AppError;
  }
  throw new Error('expected the sender to fail');
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createBrevoSender', () => {
  it('posts the email to the Brevo API with the key header and the expected body', async () => {
    const fetchFn = stubFetch(201);
    await sender(fetchFn)(message);

    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, init] = fetchFn.mock.calls[0] as FetchArgs;
    expect(url).toBe(brevoSendUrl);
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      'api-key': apiKey,
      'content-type': 'application/json',
      accept: 'application/json',
    });
    expect(JSON.parse(init?.body as string)).toEqual({
      sender: { name: 'TechRemind', email: 'sender@example.com' },
      to: [{ email: 'user@example.com' }],
      subject: 'Confirm your email',
      htmlContent: message.html,
      textContent: message.text,
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it('treats any 2xx status as success', async () => {
    for (const status of [200, 201, 202, 204]) {
      await expect(
        sender(stubFetch(status, status === 204 ? null : '{}'))(message),
      ).resolves.toBeUndefined();
    }
  });

  it('turns a non-2xx status into email_send_failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const status of [300, 400, 401, 429, 500, 503]) {
      const error = await failureOf(
        sender(stubFetch(status, '{"code":"unauthorized"}'))(message),
      );
      expect(error.code).toBe('email_send_failed');
      expect(error.status).toBe(502);
    }
  });

  it('turns a network error into email_send_failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchFn = vi.fn(() => Promise.reject(new TypeError('fetch failed')));
    const error = await failureOf(sender(fetchFn)(message));
    expect(error.code).toBe('email_send_failed');
  });

  it('turns a timeout into email_send_failed', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const hangingFetch = vi.fn((_url: FetchArgs[0], init?: FetchArgs[1]) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () =>
          reject(init.signal?.reason),
        );
      });
    });
    const error = await failureOf(
      sender(hangingFetch as unknown as typeof fetch, 20)(message),
    );
    expect(error.code).toBe('email_send_failed');
    expect(log).toHaveBeenCalledWith('Email sending failed: timeout');
  });

  it('never writes the API key, the token, the link or the body to the log', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const leakyBody = `{"message":"bad key ${apiKey} for ${link}"}`;
    await failureOf(sender(stubFetch(401, leakyBody))(message));
    await failureOf(
      sender(
        vi.fn(() =>
          Promise.reject(new TypeError(`fetch failed ${apiKey} ${link}`)),
        ),
      )(message),
    );

    expect(log).toHaveBeenCalledTimes(2);
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).not.toContain(apiKey);
    expect(logged).not.toContain(token);
    expect(logged).not.toContain(link);
    expect(logged).not.toContain('user@example.com');
    expect(log).toHaveBeenCalledWith(
      'Email sending failed: Brevo answered HTTP 401',
    );
    expect(log).toHaveBeenCalledWith('Email sending failed: network error');
  });

  it('never puts the API key, the token or the link into the error it throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = await failureOf(
      sender(
        vi.fn(() =>
          Promise.reject(new TypeError(`fetch failed ${apiKey} ${link}`)),
        ),
      )(message),
    );
    const shown = `${error.message} ${error.stack ?? ''} ${JSON.stringify(error)}`;
    expect(shown).not.toContain(apiKey);
    expect(shown).not.toContain(token);
  });
});

describe('createLogOnlySender', () => {
  it('writes the recipient, the subject and the link to the log and sends nothing', async () => {
    const lines: string[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await createLogOnlySender((line) => lines.push(line))(message);

    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('user@example.com');
    expect(lines[0]).toContain('Confirm your email');
    expect(lines[0]).toContain(link);
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

describe('createEmailSender', () => {
  it('uses the log-only sender without a Brevo key', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    await createEmailSender({
      isProduction: false,
      brevoApiKey: undefined,
      emailFrom: undefined,
      emailFromName: 'TechRemind',
    })(message);
    expect(log).toHaveBeenCalledOnce();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('uses the Brevo sender when the key and the sender address are set', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() =>
        Promise.resolve(new Response('{}', { status: 201 })),
      );
    await createEmailSender({
      isProduction: false,
      brevoApiKey: apiKey,
      emailFrom: 'sender@example.com',
      emailFromName: 'TechRemind',
    })(message);
    expect(fetchSpy).toHaveBeenCalledOnce();
    expect(fetchSpy.mock.calls[0]?.[0]).toBe(brevoSendUrl);
  });

  it('uses the Brevo sender in production when the key and the sender address are set', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(() =>
        Promise.resolve(new Response('{}', { status: 201 })),
      );
    await createEmailSender({
      isProduction: true,
      brevoApiKey: apiKey,
      emailFrom: 'sender@example.com',
      emailFromName: 'TechRemind',
    })(message);
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it('never falls back to the log-only sender in production: it throws without the key or the sender address', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const production = { isProduction: true, emailFromName: 'TechRemind' };
    expect(() =>
      createEmailSender({
        ...production,
        brevoApiKey: undefined,
        emailFrom: undefined,
      }),
    ).toThrow(/BREVO_API_KEY/);
    expect(() =>
      createEmailSender({
        ...production,
        brevoApiKey: apiKey,
        emailFrom: undefined,
      }),
    ).toThrow(/EMAIL_FROM/);
    expect(() =>
      createEmailSender({
        ...production,
        brevoApiKey: undefined,
        emailFrom: 'sender@example.com',
      }),
    ).toThrow();
    expect(() =>
      createEmailSender({ ...production, brevoApiKey: '', emailFrom: '' }),
    ).toThrow();
    expect(log).not.toHaveBeenCalled();
  });
});
