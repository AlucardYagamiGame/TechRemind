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
import {
  passwordResetCodeEmail,
  registrationCodeEmail,
  type Language,
} from '../email/templates.ts';
import { sessionExpiresAt } from '../domain/auth-session.ts';
import { AppError } from '../http/errors.ts';
import type {
  CodePurpose,
  RegistrationCodeRepository,
} from './registration-code-repository.ts';
import type { AuthRepository } from './repository.ts';
import type { PasswordHasher, PublicUser } from './service.ts';
import { hashPassword } from './password.ts';
import {
  generateToken,
  generateVerificationCode,
  hashToken,
  hashVerificationCode,
} from './token.ts';

const HOUR_MS = 60 * 60 * 1000;
const dailyWindowMs = 24 * HOUR_MS;
const codeRetentionMs = 48 * HOUR_MS;

export interface RegistrationServiceOptions {
  repository: RegistrationCodeRepository;
  users: Pick<
    AuthRepository,
    'findUserByEmail' | 'completeRegistration' | 'resetPassword'
  >;
  passwords?: Pick<PasswordHasher, 'hash'>;
  sendEmail: EmailSender;
  dailyLimit: number;
  codeSecret: string;
  now?: () => Date;
  newCode?: () => string;
}

export type RegistrationService = ReturnType<typeof createRegistrationService>;

export function createRegistrationService(options: RegistrationServiceOptions) {
  const { repository, users, sendEmail, dailyLimit, codeSecret } = options;
  const now = options.now ?? (() => new Date());
  const newCode = options.newCode ?? generateVerificationCode;
  const passwords = options.passwords ?? { hash: hashPassword };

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

  async function storeCode(
    purpose: CodePurpose,
    email: string,
    attemptId: string,
  ): Promise<{ id: string; code: string }> {
    try {
      await cleanupOldCodes();
    } catch {
      console.error('Cleaning up old registration codes failed');
    }

    const code = newCode();
    const createdAt = now();
    const id = await repository.insertCode({
      attemptId,
      email,
      purpose,
      codeHash: hashVerificationCode(codeSecret, attemptId, code),
      createdAt,
      expiresAt: verificationCodeExpiresAt(
        createdAt,
        verificationCodeTtlMinutes,
      ),
    });
    return { id, code };
  }

  async function requestResetCode(input: {
    email: string;
    language: Language;
    attemptId?: string | undefined;
  }): Promise<{ attemptId: string }> {
    await assertDailyLimitNotReached();

    const user = await users.findUserByEmail(input.email);
    const attemptId = await attemptIdFor(input.email, input.attemptId);
    const { code } = await storeCode('reset', input.email, attemptId);

    if (user?.emailVerifiedAt) {
      sendEmail({
        to: input.email,
        ...passwordResetCodeEmail(input.language, code),
      }).catch(() => {
        console.error('Sending the password reset email failed');
      });
    }
    return { attemptId };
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
    const { id, code } = await storeCode(
      'registration',
      input.email,
      attemptId,
    );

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

  const invalidCode = () =>
    new AppError(
      'invalid_or_expired_code',
      'The code is invalid or has expired',
    );

  async function matchCode(
    input: { attemptId: string; code: string },
    purpose: CodePurpose,
  ): Promise<{ id: string; email: string }> {
    const latest = await repository.findLatestCode(input.attemptId);
    const matched =
      latest &&
      latest.purpose === purpose &&
      isVerificationCodeUsable(
        latest,
        now(),
        verificationCodeMaxFailedAttempts,
      ) &&
      (await repository.tryCode({
        id: latest.id,
        codeHash: hashVerificationCode(codeSecret, input.attemptId, input.code),
        maxFailedAttempts: verificationCodeMaxFailedAttempts,
      }));
    if (!matched) throw invalidCode();
    return { id: latest.id, email: latest.email };
  }

  async function checkCode(input: {
    attemptId: string;
    code: string;
  }): Promise<void> {
    await matchCode(input, 'registration');
  }

  async function checkResetCode(input: {
    attemptId: string;
    code: string;
  }): Promise<void> {
    await matchCode(input, 'reset');
  }

  async function completeReset(input: {
    attemptId: string;
    code: string;
    password: string;
  }): Promise<{ user: PublicUser; sessionToken: string }> {
    const matched = await matchCode(input, 'reset');
    const passwordHash = await passwords.hash(input.password);
    const sessionToken = generateToken();
    const completedAt = now();
    const user = await users.resetPassword({
      email: matched.email,
      passwordHash,
      session: {
        id: hashToken(sessionToken),
        expiresAt: sessionExpiresAt(completedAt),
      },
      claimCode: async (executor) => {
        if (!(await repository.claimCode(matched.id, completedAt, executor)))
          throw invalidCode();
      },
    });
    return {
      user: {
        email: user.email,
        role: user.role === 'admin' ? 'admin' : 'user',
        avatarUrl: user.avatarUrl,
      },
      sessionToken,
    };
  }

  async function complete(input: {
    attemptId: string;
    code: string;
    password: string;
  }): Promise<{ user: PublicUser; sessionToken: string }> {
    const matched = await matchCode(input, 'registration');
    const passwordHash = await passwords.hash(input.password);
    const sessionToken = generateToken();
    const completedAt = now();
    const user = await users.completeRegistration({
      email: matched.email,
      passwordHash,
      now: completedAt,
      session: {
        id: hashToken(sessionToken),
        expiresAt: sessionExpiresAt(completedAt),
      },
      claimCode: async (executor) => {
        if (!(await repository.claimCode(matched.id, completedAt, executor)))
          throw invalidCode();
      },
    });
    return {
      user: {
        email: user.email,
        role: user.role === 'admin' ? 'admin' : 'user',
        avatarUrl: user.avatarUrl,
      },
      sessionToken,
    };
  }

  return {
    requestCode,
    checkCode,
    complete,
    requestResetCode,
    checkResetCode,
    completeReset,
    cleanupOldCodes,
  };
}
