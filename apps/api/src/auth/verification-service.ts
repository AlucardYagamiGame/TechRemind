// Use cases for the Verification link, without HTTP: sending the email, checking and claiming the token,
// the daily cap and the cleanup. The router (part 2) calls these functions in this order for register and resend:
//   assertDailyLimitNotReached() FIRST (the same answer for every address, before anything is changed),
//   then find / create / update the account, then sendVerificationEmail().
import { verificationLinkTtlHours } from '../config/rate-limits.ts';
import { isVerificationLinkValid, verificationLinkExpiresAt } from '../domain/verification-link.ts';
import { verificationEmail, type Language } from '../email/templates.ts';
import type { EmailSender } from '../email/send-email.ts';
import { AppError } from '../http/errors.ts';
import { generateToken, hashToken } from './token.ts';
import type { UpdateExecutor, VerificationRepository } from './verification-repository.ts';

const HOUR_MS = 60 * 60 * 1000;
// The cap counts emails created in a rolling 24 hours.
export const dailyWindowMs = 24 * HOUR_MS;
// Token rows are kept for 2 days, so the 24-hour count stays correct.
export const tokenRetentionMs = 48 * HOUR_MS;

export interface VerificationServiceOptions {
  repository: VerificationRepository;
  sendEmail: EmailSender;
  // From config (APP_BASE_URL), never from the request: no trailing slash.
  appBaseUrl: string;
  // From config (EMAIL_DAILY_LIMIT).
  dailyLimit: number;
  linkTtlHours?: number;
  // Parameters so tests are deterministic.
  now?: () => Date;
  newToken?: () => string;
}

export interface SendVerificationEmailInput {
  userId: string;
  email: string;
  language: Language;
}

export interface ValidVerificationToken {
  // The row id (SHA-256 hash of the token), used to claim it.
  tokenId: string;
  userId: string;
}

export type VerificationService = ReturnType<typeof createVerificationService>;

export function createVerificationService(options: VerificationServiceOptions) {
  const { repository, sendEmail, appBaseUrl, dailyLimit } = options;
  const linkTtlHours = options.linkTtlHours ?? verificationLinkTtlHours;
  const now = options.now ?? (() => new Date());
  const newToken = options.newToken ?? generateToken;

  const invalidLink = () => new AppError('invalid_or_expired_link', 'The link is invalid or has expired');

  // 503 when `dailyLimit` emails were already created in the last 24 hours. Nothing is changed or sent.
  async function assertDailyLimitNotReached(): Promise<void> {
    const since = new Date(now().getTime() - dailyWindowMs);
    const sent = await repository.countCreatedSince(since);
    if (sent >= dailyLimit) {
      throw new AppError('email_daily_limit_reached', 'Emails cannot be sent right now, try again later');
    }
  }

  // Deletes token rows older than 2 days. Called on server start and on every create.
  async function cleanupOldTokens(): Promise<void> {
    await repository.deleteCreatedBefore(new Date(now().getTime() - tokenRetentionMs));
  }

  // Creates a new token row, sends the email and, if sending fails, deletes the row again so that the
  // previous link (if any) is still the latest and keeps working, and the failed row does not count as a sent email.
  async function sendVerificationEmail(input: SendVerificationEmailInput): Promise<void> {
    try {
      await cleanupOldTokens();
    } catch {
      // Cleanup is housekeeping: it must not block the User, the next create or start tries again.
      console.error('Cleaning up old verification tokens failed');
    }

    const token = newToken();
    const tokenId = hashToken(token);
    const createdAt = now();
    await repository.insertToken({
      id: tokenId,
      userId: input.userId,
      createdAt,
      expiresAt: verificationLinkExpiresAt(createdAt, linkTtlHours),
    });

    try {
      const link = `${appBaseUrl}/verify-email?token=${token}`;
      await sendEmail({ to: input.email, ...verificationEmail(input.language, link) });
    } catch (error) {
      try {
        await repository.deleteToken(tokenId);
      } catch {
        console.error('Deleting the verification token after a failed send failed');
      }
      if (error instanceof AppError && error.code === 'email_send_failed') throw error;
      // Whatever went wrong is not shown to the client and not logged (the error could contain the link).
      console.error('Email sending failed: unexpected error');
      throw new AppError('email_send_failed', 'Could not send the email');
    }
  }

  // Reads the token and applies the rule from domain/. Invalid (unknown, used, expired, replaced by a newer email,
  // changed): always the same error, nothing is changed.
  async function findValidToken(token: string): Promise<ValidVerificationToken> {
    const record = await repository.findToken(hashToken(token));
    if (!record || !isVerificationLinkValid(record, now())) throw invalidLink();
    return { tokenId: record.id, userId: record.userId };
  }

  // Uses the token up. `executor` lets the caller run it inside the transaction that also verifies the account
  // and creates the login session. If another request claimed it first: the same error as for an invalid link.
  async function claimToken(tokenId: string, executor?: UpdateExecutor): Promise<void> {
    const claimed = await repository.claimToken(tokenId, now(), executor);
    if (!claimed) throw invalidLink();
  }

  return { assertDailyLimitNotReached, cleanupOldTokens, sendVerificationEmail, findValidToken, claimToken };
}
