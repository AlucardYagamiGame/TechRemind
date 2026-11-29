// An email address is stored and compared trimmed and lowercased (unique index on users.email, rate-limit keys).
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
