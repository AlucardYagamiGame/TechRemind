import { AppError } from '../http/errors.ts';

export interface EmailMessage {
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}

export type EmailSender = (message: EmailMessage) => Promise<void>;

export const brevoSendUrl = 'https://api.brevo.com/v3/smtp/email';
const defaultTimeoutMs = 10_000;

export interface BrevoSenderOptions {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

function failure(): AppError {
  return new AppError('email_send_failed', 'Could not send the email');
}

export function createBrevoSender(options: BrevoSenderOptions): EmailSender {
  const {
    apiKey,
    fromEmail,
    fromName,
    timeoutMs = defaultTimeoutMs,
    fetchFn = fetch,
  } = options;

  return async (message) => {
    let response: Response;
    try {
      response = await fetchFn(brevoSendUrl, {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: message.to }],
          ...(message.replyTo ? { replyTo: { email: message.replyTo } } : {}),
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      console.error(
        `Email sending failed: ${timedOut ? 'timeout' : 'network error'}`,
      );
      throw failure();
    }

    await response.body?.cancel().catch(() => undefined);
    if (response.status < 200 || response.status > 299) {
      console.error(
        `Email sending failed: Brevo answered HTTP ${response.status}`,
      );
      throw failure();
    }
  };
}

export function createLogOnlySender(
  log: (line: string) => void = console.log,
): EmailSender {
  return (message) => {
    log(
      `Email not sent (no BREVO_API_KEY). To: ${message.to}. Subject: ${message.subject}\n${message.text}`,
    );
    return Promise.resolve();
  };
}

export interface EmailSenderConfig {
  isProduction: boolean;
  brevoApiKey: string | undefined;
  emailFrom: string | undefined;
  emailFromName: string;
}

export function createEmailSender(config: EmailSenderConfig): EmailSender {
  if (config.brevoApiKey && config.emailFrom) {
    return createBrevoSender({
      apiKey: config.brevoApiKey,
      fromEmail: config.emailFrom,
      fromName: config.emailFromName,
    });
  }
  if (config.isProduction) {
    throw new Error(
      'BREVO_API_KEY and EMAIL_FROM are required in production: the log-only email sender is not allowed',
    );
  }
  return createLogOnlySender();
}
