import { createHash, createHmac, randomBytes, randomInt } from 'node:crypto';

export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

export function generateVerificationCode(): string {
  return randomInt(1_000_000).toString().padStart(6, '0');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function hashVerificationCode(
  secret: string,
  attemptId: string,
  code: string,
): string {
  return createHmac('sha256', secret)
    .update(`${attemptId}:${code}`)
    .digest('hex');
}
