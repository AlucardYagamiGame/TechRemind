// Origin check for state-changing requests (POST, PUT, DELETE), a second line of defence next to SameSite=Lax cookies.
// The `Origin` header must have the same host (and port) as the `Host` header of the request.
// A missing `Origin` is refused in production and allowed in development and tests (Supertest, curl).
import type { RequestHandler } from 'express';
import { AppError } from './errors.ts';

const checkedMethods = new Set(['POST', 'PUT', 'DELETE']);

function forbidden(): AppError {
  return new AppError('forbidden_origin', 'Request origin is not allowed');
}

export function createOriginCheck(options: { isProduction: boolean }): RequestHandler {
  return (request, _response, next) => {
    if (!checkedMethods.has(request.method)) {
      next();
      return;
    }

    const origin = request.get('origin');
    if (origin === undefined) {
      next(options.isProduction ? forbidden() : undefined);
      return;
    }

    let originHost: string;
    try {
      // `Origin: null` (sandboxed pages) and other junk are not URLs and are refused.
      originHost = new URL(origin).host;
    } catch {
      next(forbidden());
      return;
    }
    const requestHost = request.get('host');
    next(requestHost !== undefined && originHost.toLowerCase() === requestHost.toLowerCase() ? undefined : forbidden());
  };
}
