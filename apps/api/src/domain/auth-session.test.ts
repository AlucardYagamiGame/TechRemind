import { describe, expect, it } from 'vitest';
import {
  isSessionExpired,
  sessionExpiresAt,
  sessionExtendIntervalMs,
  sessionLifetimeMs,
  shouldExtendSession,
} from './auth-session.ts';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-11-29T10:00:00.000Z');

describe('sessionExpiresAt', () => {
  it('is 30 days after now', () => {
    expect(sessionLifetimeMs).toBe(30 * DAY);
    expect(sessionExpiresAt(now).toISOString()).toBe(
      '2026-12-29T10:00:00.000Z',
    );
  });
});

describe('isSessionExpired', () => {
  it('is false before the expiry and true at and after it', () => {
    expect(isSessionExpired(new Date(now.getTime() + 1), now)).toBe(false);
    expect(isSessionExpired(now, now)).toBe(true);
    expect(isSessionExpired(new Date(now.getTime() - 1), now)).toBe(true);
  });
});

describe('shouldExtendSession', () => {
  it('does not extend a session that was created or extended less than a day ago', () => {
    expect(sessionExtendIntervalMs).toBe(DAY);
    const justCreated = sessionExpiresAt(now);
    expect(shouldExtendSession(justCreated, now)).toBe(false);
    const later = new Date(now.getTime() + DAY - 1);
    expect(shouldExtendSession(justCreated, later)).toBe(false);
  });

  it('extends a session whose expiry would move by at least one day', () => {
    const created = sessionExpiresAt(now);
    expect(shouldExtendSession(created, new Date(now.getTime() + DAY))).toBe(
      true,
    );
    expect(
      shouldExtendSession(created, new Date(now.getTime() + 10 * DAY)),
    ).toBe(true);
  });
});
