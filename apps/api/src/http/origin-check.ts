import type { RequestHandler } from 'express';
import { AppError } from './errors.ts';

const checkedMethods = new Set(['POST', 'PUT', 'DELETE']);

function forbidden(): AppError {
  return new AppError('forbidden_origin', 'Request origin is not allowed');
}

export function createOriginCheck(options: {
  isProduction: boolean;
}): RequestHandler {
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
      originHost = new URL(origin).host;
    } catch {
      next(forbidden());
      return;
    }
    const requestHost = request.get('host');
    next(
      requestHost !== undefined &&
        originHost.toLowerCase() === requestHost.toLowerCase()
        ? undefined
        : forbidden(),
    );
  };
}
