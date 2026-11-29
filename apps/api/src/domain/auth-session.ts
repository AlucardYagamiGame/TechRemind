// Rules for login sessions (the `auth_sessions` rows, not training Sessions). Pure functions: `now` is a parameter.

const DAY_MS = 24 * 60 * 60 * 1000;

// The cookie and the row live about 30 days.
export const sessionLifetimeMs = 30 * DAY_MS;
// The expiry is extended at most once per day while the User is active.
export const sessionExtendIntervalMs = DAY_MS;

export function sessionExpiresAt(now: Date): Date {
  return new Date(now.getTime() + sessionLifetimeMs);
}

// Expired from the moment `expiresAt` is reached.
export function isSessionExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() >= expiresAt.getTime();
}

// Extend only when the new expiry would be at least one day later than the saved one,
// so a User who makes many requests causes at most one write per day.
export function shouldExtendSession(expiresAt: Date, now: Date): boolean {
  return sessionExpiresAt(now).getTime() - expiresAt.getTime() >= sessionExtendIntervalMs;
}
