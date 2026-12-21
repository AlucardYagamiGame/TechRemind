import { describe, expect, it } from 'vitest';
import {
  readCookie,
  sessionCookieName,
  sessionCookieOptions,
} from './session-cookie.ts';

describe('sessionCookieName', () => {
  it('is __Host-auth in production and auth otherwise (never "session")', () => {
    expect(sessionCookieName(true)).toBe('__Host-auth');
    expect(sessionCookieName(false)).toBe('auth');
  });
});

describe('sessionCookieOptions', () => {
  it('is HttpOnly, SameSite=Lax, Path=/ and lives about 30 days; Secure only in production; no Domain', () => {
    const production = sessionCookieOptions(true);
    expect(production).toEqual({
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: true,
      maxAge: 30 * 24 * 60 * 60 * 1000,
    });
    expect(sessionCookieOptions(false).secure).toBe(false);
    expect(production).not.toHaveProperty('domain');
  });
});

describe('readCookie', () => {
  it('does not match a cookie whose name only ends or starts like the wanted one', () => {
    expect(
      readCookie('xauth=1; auth2=2; __Host-auth=3', 'auth'),
    ).toBeUndefined();
    expect(readCookie('__Host-auth=3', '__Host-auth')).toBe('3');
  });
});
