const DAY_MS = 24 * 60 * 60 * 1000;

export const sessionLifetimeMs = 30 * DAY_MS;
export const sessionExtendIntervalMs = DAY_MS;

export function sessionExpiresAt(now: Date): Date {
  return new Date(now.getTime() + sessionLifetimeMs);
}

export function isSessionExpired(expiresAt: Date, now: Date): boolean {
  return now.getTime() >= expiresAt.getTime();
}

export function shouldExtendSession(expiresAt: Date, now: Date): boolean {
  return (
    sessionExpiresAt(now).getTime() - expiresAt.getTime() >=
    sessionExtendIntervalMs
  );
}
