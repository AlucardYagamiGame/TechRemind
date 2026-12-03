const HOUR_MS = 60 * 60 * 1000;

export function verificationLinkExpiresAt(
  sentAt: Date,
  ttlHours: number,
): Date {
  return new Date(sentAt.getTime() + ttlHours * HOUR_MS);
}

export interface VerificationLinkRecord {
  expiresAt: Date;
  usedAt: Date | null;
  isLatest: boolean;
}

export function isVerificationLinkValid(
  link: VerificationLinkRecord,
  now: Date,
): boolean {
  if (link.usedAt !== null) return false;
  if (now.getTime() >= link.expiresAt.getTime()) return false;
  return link.isLatest;
}
