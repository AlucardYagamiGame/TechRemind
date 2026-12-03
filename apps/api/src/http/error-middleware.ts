import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from 'zod';
import { AppError, errorBody } from './errors.ts';
import { logError } from './safe-error-log.ts';
import { validationError } from './validate.ts';

export const apiNotFound: RequestHandler = (_request, _response, next) => {
  next(new AppError('not_found', 'Not found'));
};

function bodyParserErrorType(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null) return undefined;
  const type = (error as { type?: unknown }).type;
  return typeof type === 'string' && type.startsWith('entity.')
    ? type
    : undefined;
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof ZodError) return validationError(error, undefined);
  const bodyError = bodyParserErrorType(error);
  if (bodyError === 'entity.too.large')
    return new AppError('payload_too_large', 'Request body is too large');
  if (bodyError)
    return new AppError('validation_error', 'Invalid request body');
  logError('Unexpected error', error);
  return new AppError('internal_error', 'Internal server error');
}

export const errorMiddleware: ErrorRequestHandler = (
  error,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }
  const appError = toAppError(error);
  response.status(appError.status).json(errorBody(appError));
};
