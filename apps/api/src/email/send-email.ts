// Sending email. `EmailSender` is injected into the verification service: the Brevo sender in production,
// the log-only sender in development without a key, a fake in tests (tests never call the network).
import { AppError } from '../http/errors.ts';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

// Resolves when the provider accepted the email; any failure rejects with AppError('email_send_failed').
export type EmailSender = (message: EmailMessage) => Promise<void>;

export const brevoSendUrl = 'https://api.brevo.com/v3/smtp/email';
const defaultTimeoutMs = 10_000;

export interface BrevoSenderOptions {
  apiKey: string;
  fromEmail: string;
  fromName: string;
  timeoutMs?: number;
  // Parameter so tests can stub the network.
  fetchFn?: typeof fetch;
}

function failure(): AppError {
  return new AppError('email_send_failed', 'Could not send the email');
}

// Never log the API key, the token, the link or the message: only what kind of failure it was and the HTTP status.
export function createBrevoSender(options: BrevoSenderOptions): EmailSender {
  const { apiKey, fromEmail, fromName, timeoutMs = defaultTimeoutMs, fetchFn = fetch } = options;

  return async (message) => {
    let response: Response;
    try {
      response = await fetchFn(brevoSendUrl, {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: message.to }],
          subject: message.subject,
          htmlContent: message.html,
          textContent: message.text,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      console.error(`Email sending failed: ${timedOut ? 'timeout' : 'network error'}`);
      throw failure();
    }

    // Free the connection; the body is not needed (and is never logged).
    await response.body?.cancel().catch(() => undefined);
    // Any 2xx status means Brevo accepted the email.
    if (response.status < 200 || response.status > 299) {
      console.error(`Email sending failed: Brevo answered HTTP ${response.status}`);
      throw failure();
    }
  };
}

// Development without BREVO_API_KEY: sends nothing and writes the email (with the link) to the log.
export function createLogOnlySender(log: (line: string) => void = console.log): EmailSender {
  return (message) => {
    log(`Email not sent (no BREVO_API_KEY). To: ${message.to}. Subject: ${message.subject}\n${message.text}`);
    return Promise.resolve();
  };
}

export interface EmailSenderConfig {
  isProduction: boolean;
  brevoApiKey: string | undefined;
  emailFrom: string | undefined;
  emailFromName: string;
}

// The real sender needs the key and the sender address (config/env.ts requires both in production).
// Production never falls back to the log-only sender (it would write Verification links to the log and send
// nothing), even if config/env.ts is changed or bypassed: it throws, so the server does not start.
export function createEmailSender(config: EmailSenderConfig): EmailSender {
  if (config.brevoApiKey && config.emailFrom) {
    return createBrevoSender({
      apiKey: config.brevoApiKey,
      fromEmail: config.emailFrom,
      fromName: config.emailFromName,
    });
  }
  if (config.isProduction) {
    throw new Error('BREVO_API_KEY and EMAIL_FROM are required in production: the log-only email sender is not allowed');
  }
  return createLogOnlySender();
}
