import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../http/errors.ts';
import {
  brevoSendUrl,
  createBrevoSender,
  createEmailSender,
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

describe('createEmailSender', () => {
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
