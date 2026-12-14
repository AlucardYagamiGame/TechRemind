import { randomUUID } from 'node:crypto';
import {
  verificationCodeMaxFailedAttempts,
  verificationCodeTtlMinutes,
} from '../config/rate-limits.ts';
import {
  isVerificationCodeUsable,
  verificationCodeExpiresAt,
} from '../domain/verification-code.ts';
import type { EmailSender } from '../email/send-email.ts';
import { registrationCodeEmail, type Language } from '../email/templates.ts';
import { AppError } from '../http/errors.ts';
import type { RegistrationCodeRepository } from './registration-code-repository.ts';
import type { AuthRepository } from './repository.ts';
import { generateVerificationCode, hashToken } from './token.ts';

const HOUR_MS = 60 * 60 * 1000;
const dailyWindowMs = 24 * HOUR_MS;
const codeRetentionMs = 48 * HOUR_MS;

export interface RegistrationServiceOptions {
  repository: RegistrationCodeRepository;
  users: Pick<AuthRepository, 'findUserByEmail'>;
  sendEmail: EmailSender;
  dailyLimit: number;
  now?: () => Date;
  newCode?: () => string;
}

export type RegistrationService = ReturnType<typeof createRegistrationService>;

export function createRegistrationService(options: RegistrationServiceOptions) {
  const { repository, users, sendEmail, dailyLimit } = options;
  const now = options.now ?? (() => new Date());
  const newCode = options.newCode ?? generateVerificationCode;

  async function assertDailyLimitNotReached(): Promise<void> {
    const since = new Date(now().getTime() - dailyWindowMs);
    if ((await repository.countCreatedSince(since)) >= dailyLimit) {
      throw new AppError(
        'email_daily_limit_reached',
        'Emails cannot be sent right now, try again later',
      );
    }
  }

  async function cleanupOldCodes(): Promise<void> {
    await repository.deleteCreatedBefore(
      new Date(now().getTime() - codeRetentionMs),
    );
  }

  async function attemptIdFor(
    email: string,
    attemptId: string | undefined,
  ): Promise<string> {
    if (attemptId) {
      const latest = await repository.findLatestCode(attemptId);
      if (latest?.email === email) return attemptId;
    }
    return randomUUID();
  }

  async function requestCode(input: {
    email: string;
    language: Language;
    attemptId?: string | undefined;
  }): Promise<{ attemptId: string }> {
    await assertDailyLimitNotReached();

    const user = await users.findUserByEmail(input.email);
    if (user?.emailVerifiedAt)
      throw new AppError('email_taken', 'This email is already registered');

    const attemptId = await attemptIdFor(input.email, input.attemptId);
    try {
      await cleanupOldCodes();
    } catch {
      console.error('Cleaning up old registration codes failed');
    }

    const code = newCode();
    const createdAt = now();
    const id = await repository.insertCode({
      attemptId,
      email: input.email,
      codeHash: hashToken(code),
      createdAt,
      expiresAt: verificationCodeExpiresAt(
        createdAt,
        verificationCodeTtlMinutes,
      ),
    });

    try {
      await sendEmail({
        to: input.email,
        ...registrationCodeEmail(input.language, code),
      });
    } catch (error) {
      try {
        await repository.deleteCode(id);
      } catch {
        console.error(
          'Deleting the registration code after a failed send failed',
        );
      }
      if (error instanceof AppError && error.code === 'email_send_failed')
        throw error;
      console.error('Email sending failed: unexpected error');
      throw new AppError('email_send_failed', 'Could not send the email');
    }
    return { attemptId };
  }

  async function checkCode(input: {
    attemptId: string;
    code: string;
  }): Promise<void> {
    const latest = await repository.findLatestCode(input.attemptId);
    const matched =
      latest &&
      isVerificationCodeUsable(
        latest,
        now(),
        verificationCodeMaxFailedAttempts,
      ) &&
      (await repository.tryCode({
        id: latest.id,
        codeHash: hashToken(input.code),
        maxFailedAttempts: verificationCodeMaxFailedAttempts,
      }));
    if (!matched)
      throw new AppError(
        'invalid_or_expired_code',
        'The code is invalid or has expired',
      );
  }

  return { requestCode, checkCode, cleanupOldCodes };
}
