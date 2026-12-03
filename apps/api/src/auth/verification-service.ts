import { verificationLinkTtlHours } from '../config/rate-limits.ts';
import {
  isVerificationLinkValid,
  verificationLinkExpiresAt,
} from '../domain/verification-link.ts';
import { verificationEmail, type Language } from '../email/templates.ts';
import type { EmailSender } from '../email/send-email.ts';
import { AppError } from '../http/errors.ts';
import { generateToken, hashToken } from './token.ts';
import type {
  UpdateExecutor,
  VerificationRepository,
} from './verification-repository.ts';

const HOUR_MS = 60 * 60 * 1000;
export const dailyWindowMs = 24 * HOUR_MS;
export const tokenRetentionMs = 48 * HOUR_MS;

export interface VerificationServiceOptions {
  repository: VerificationRepository;
  sendEmail: EmailSender;
  appBaseUrl: string;
  dailyLimit: number;
  linkTtlHours?: number;
  now?: () => Date;
  newToken?: () => string;
}

export interface SendVerificationEmailInput {
  userId: string;
  email: string;
  language: Language;
}

export interface ValidVerificationToken {
  tokenId: string;
  userId: string;
}

export type VerificationService = ReturnType<typeof createVerificationService>;

export function createVerificationService(options: VerificationServiceOptions) {
  const { repository, sendEmail, appBaseUrl, dailyLimit } = options;
  const linkTtlHours = options.linkTtlHours ?? verificationLinkTtlHours;
  const now = options.now ?? (() => new Date());
  const newToken = options.newToken ?? generateToken;

  const invalidLink = () =>
    new AppError(
      'invalid_or_expired_link',
      'The link is invalid or has expired',
    );

  async function assertDailyLimitNotReached(): Promise<void> {
    const since = new Date(now().getTime() - dailyWindowMs);
    const sent = await repository.countCreatedSince(since);
    if (sent >= dailyLimit) {
      throw new AppError(
        'email_daily_limit_reached',
        'Emails cannot be sent right now, try again later',
      );
    }
  }

  async function cleanupOldTokens(): Promise<void> {
    await repository.deleteCreatedBefore(
      new Date(now().getTime() - tokenRetentionMs),
    );
  }

  async function sendVerificationEmail(
    input: SendVerificationEmailInput,
  ): Promise<void> {
    try {
      await cleanupOldTokens();
    } catch {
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
      await sendEmail({
        to: input.email,
        ...verificationEmail(input.language, link),
      });
    } catch (error) {
      try {
        await repository.deleteToken(tokenId);
      } catch {
        console.error(
          'Deleting the verification token after a failed send failed',
        );
      }
      if (error instanceof AppError && error.code === 'email_send_failed')
        throw error;
      console.error('Email sending failed: unexpected error');
      throw new AppError('email_send_failed', 'Could not send the email');
    }
  }

  async function findValidToken(
    token: string,
  ): Promise<ValidVerificationToken> {
    const record = await repository.findToken(hashToken(token));
    if (!record || !isVerificationLinkValid(record, now())) throw invalidLink();
    return { tokenId: record.id, userId: record.userId };
  }

  async function claimToken(
    tokenId: string,
    executor?: UpdateExecutor,
  ): Promise<void> {
    const claimed = await repository.claimToken(tokenId, now(), executor);
    if (!claimed) throw invalidLink();
  }

  return {
    assertDailyLimitNotReached,
    cleanupOldTokens,
    sendVerificationEmail,
    findValidToken,
    claimToken,
  };
}
