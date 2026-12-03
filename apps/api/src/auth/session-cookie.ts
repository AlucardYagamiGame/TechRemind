import type { CookieOptions } from 'express';
import { sessionLifetimeMs } from '../domain/auth-session.ts';

export function sessionCookieName(isProduction: boolean): string {
  return isProduction ? '__Host-auth' : 'auth';
}

function baseCookieOptions(isProduction: boolean): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', path: '/', secure: isProduction };
}

export function sessionCookieOptions(isProduction: boolean): CookieOptions {
  return { ...baseCookieOptions(isProduction), maxAge: sessionLifetimeMs };
}

export function clearCookieOptions(isProduction: boolean): CookieOptions {
  return baseCookieOptions(isProduction);
}

export function readCookie(
  header: string | undefined,
  name: string,
): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1 || part.slice(0, separator).trim() !== name) continue;
    let value = part.slice(separator + 1).trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"'))
      value = value.slice(1, -1);
    try {
      return decodeURIComponent(value);
    } catch {
      return undefined;
    }
  }
  return undefined;
}
