import type { RequestHandler } from 'express';
import type { UserLocals } from './authentication-middleware.ts';
import { AppError } from './errors.ts';

export const requireUser: RequestHandler = (_request, response, next) => {
  if (!(response.locals as UserLocals).userId)
    throw new AppError('unauthorized', 'Login required');
  next();
};

export const requireAdmin: RequestHandler = (_request, response, next) => {
  if ((response.locals as UserLocals).userRole !== 'admin')
    throw new AppError('forbidden', 'Admin only');
  next();
};
