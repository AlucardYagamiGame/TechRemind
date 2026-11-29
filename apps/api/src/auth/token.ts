// Random tokens (Verification link now, login session cookie later). Only the SHA-256 hash is stored in the database.
import { createHash, randomBytes } from 'node:crypto';

// 32 random bytes as base64url (43 characters, safe inside a URL).
export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

// SHA-256 as hex: this is the `id` of the database row.
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
