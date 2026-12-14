import type { RequestHandler } from 'express';
import type { AuthService } from '../auth/service.ts';
import {
  readCookie,
  sessionCookieName,
  sessionCookieOptions,
} from '../auth/session-cookie.ts';

export interface OptionalUserOptions {
  service: Pick<AuthService, 'findSessionUser'>;
  isProduction: boolean;
}

export interface UserLocals {
  userId?: string;
  userRole?: string;
  userEmail?: string;
}

export function createOptionalUser({
  service,
  isProduction,
}: OptionalUserOptions): RequestHandler {
  const cookieName = sessionCookieName(isProduction);

  return async (request, response, next) => {
    const token = readCookie(request.headers.cookie, cookieName);
    const found = token ? await service.findSessionUser(token) : undefined;
    if (token && found?.extended)
      response.cookie(cookieName, token, sessionCookieOptions(isProduction));
    if (found)
      Object.assign(response.locals as UserLocals, {
        userId: found.userId,
        userRole: found.user.role,
        userEmail: found.user.email,
      });
    next();
  };
}
