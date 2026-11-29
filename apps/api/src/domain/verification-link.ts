// Rules for the Verification link (pure functions: no database, no clock; `now` is a parameter).

const HOUR_MS = 60 * 60 * 1000;

// The link works until `sentAt` + ttlHours (exclusive).
export function verificationLinkExpiresAt(sentAt: Date, ttlHours: number): Date {
  return new Date(sentAt.getTime() + ttlHours * HOUR_MS);
}

export interface VerificationLinkRecord {
  expiresAt: Date;
  usedAt: Date | null;
  // true when the User has no newer email: a new email makes every older link invalid.
  isLatest: boolean;
}

// Valid = not used, not expired (`now < expiresAt`: at exactly the expiry moment it is invalid) and the latest one.
export function isVerificationLinkValid(link: VerificationLinkRecord, now: Date): boolean {
  if (link.usedAt !== null) return false;
  if (now.getTime() >= link.expiresAt.getTime()) return false;
  return link.isLatest;
}
