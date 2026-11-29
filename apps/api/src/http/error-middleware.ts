// The one place that builds error responses. Wire it LAST in server.ts:
//   app.use('/api', apiNotFound); ...routers...; app.use(errorMiddleware);
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError, errorBody } from './errors.ts';
import { logError } from './safe-error-log.ts';
import { validationError } from './validate.ts';

// Unknown /api routes: JSON 404 instead of the default HTML page.
export const apiNotFound: RequestHandler = (_request, _response, next) => {
  next(new AppError('not_found', 'Not found'));
};

// body-parser (express.json) reports a malformed or too large body with `type: 'entity.*'` and status 4xx.
function bodyParserErrorType(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const type = (error as { type?: unknown }).type;
  return typeof type === 'string' && type.startsWith('entity.') ? type : undefined;
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) return validationError(error, undefined);
  const bodyError = bodyParserErrorType(error);
  if (bodyError === 'entity.too.large') return new AppError('payload_too_large', 'Request body is too large');
  if (bodyError) return new AppError('validation_error', 'Invalid request body');
  // A safe summary stays in the log (never the raw error: it can hold query parameters); the client gets a generic
  // message, never a stack trace.
  logError('Unexpected error', error);
  return new AppError('internal_error', 'Internal server error');
}

// Express recognises an error handler by its four parameters, so `next` must stay in the list.
export const errorMiddleware: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  const appError = toAppError(error);
  response.status(appError.status).json(errorBody(appError));
};
