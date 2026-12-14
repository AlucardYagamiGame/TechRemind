const MINUTE_MS = 60 * 1000;

export function verificationCodeExpiresAt(
  sentAt: Date,
  ttlMinutes: number,
): Date {
  return new Date(sentAt.getTime() + ttlMinutes * MINUTE_MS);
}

export interface VerificationCodeState {
  expiresAt: Date;
  usedAt: Date | null;
  failedAttempts: number;
}

export function isVerificationCodeUsable(
  code: VerificationCodeState,
  now: Date,
  maxFailedAttempts: number,
): boolean {
  if (code.usedAt !== null) return false;
  if (now.getTime() >= code.expiresAt.getTime()) return false;
  return code.failedAttempts < maxFailedAttempts;
}
