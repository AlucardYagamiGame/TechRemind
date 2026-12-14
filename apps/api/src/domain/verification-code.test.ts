import { describe, expect, it } from 'vitest';
import {
  verificationCodeMaxFailedAttempts,
  verificationCodeTtlMinutes,
} from '../config/rate-limits.ts';
import {
  isVerificationCodeUsable,
  verificationCodeExpiresAt,
} from './verification-code.ts';

const sentAt = new Date('2026-12-14T10:00:00.000Z');
const expiresAt = new Date('2026-12-14T10:15:00.000Z');
const fresh = { expiresAt, usedAt: null, failedAttempts: 0 };

describe('verification code rules', () => {
  it('lives 15 minutes and allows 5 wrong entries', () => {
    expect(verificationCodeTtlMinutes).toBe(15);
    expect(verificationCodeMaxFailedAttempts).toBe(5);
    expect(
      verificationCodeExpiresAt(sentAt, verificationCodeTtlMinutes),
    ).toEqual(expiresAt);
  });

  it('works until the last millisecond and not at 15 minutes', () => {
    const lastMoment = new Date(expiresAt.getTime() - 1);
    expect(isVerificationCodeUsable(fresh, lastMoment, 5)).toBe(true);
    expect(isVerificationCodeUsable(fresh, expiresAt, 5)).toBe(false);
  });

  it('does not work once used', () => {
    expect(
      isVerificationCodeUsable({ ...fresh, usedAt: sentAt }, sentAt, 5),
    ).toBe(false);
  });

  it('works after 4 wrong entries and not after 5', () => {
    expect(
      isVerificationCodeUsable({ ...fresh, failedAttempts: 4 }, sentAt, 5),
    ).toBe(true);
    expect(
      isVerificationCodeUsable({ ...fresh, failedAttempts: 5 }, sentAt, 5),
    ).toBe(false);
  });
});
