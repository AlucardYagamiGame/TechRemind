import { describe, expect, it } from 'vitest';
import {
  clearCookieOptions,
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

  it('the options for clearing have no lifetime but the same attributes', () => {
    expect(clearCookieOptions(true)).toEqual({
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      secure: true,
    });
  });
});

describe('readCookie', () => {
  it('returns undefined without a header or without the cookie', () => {
    expect(readCookie(undefined, 'auth')).toBeUndefined();
    expect(readCookie('', 'auth')).toBeUndefined();
    expect(readCookie('a=1; b=2', 'auth')).toBeUndefined();
  });

  it('reads one cookie among several, with or without spaces', () => {
    expect(readCookie('auth=abc', 'auth')).toBe('abc');
    expect(readCookie('a=1; auth=abc; b=2', 'auth')).toBe('abc');
    expect(readCookie('a=1;auth=abc;b=2', 'auth')).toBe('abc');
    expect(readCookie('  auth = abc ', 'auth')).toBe('abc');
  });

  it('does not match a cookie whose name only ends or starts like the wanted one', () => {
    expect(
      readCookie('xauth=1; auth2=2; __Host-auth=3', 'auth'),
    ).toBeUndefined();
    expect(readCookie('__Host-auth=3', '__Host-auth')).toBe('3');
  });

  it('keeps "=" inside the value and decodes percent escapes and quotes', () => {
    expect(readCookie('auth=a=b', 'auth')).toBe('a=b');
    expect(readCookie('auth=a%20b', 'auth')).toBe('a b');
    expect(readCookie('auth="quoted"', 'auth')).toBe('quoted');
  });

  it('returns the first cookie when the name repeats', () => {
    expect(readCookie('auth=first; auth=second', 'auth')).toBe('first');
  });

  it('returns undefined for a broken percent escape and ignores parts without "="', () => {
    expect(readCookie('auth=%E0%A4%A', 'auth')).toBeUndefined();
    expect(readCookie('garbage; auth=ok', 'auth')).toBe('ok');
  });
});
