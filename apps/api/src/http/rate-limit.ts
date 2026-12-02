import rateLimit, { ipKeyGenerator, type RateLimitRequestHandler } from 'express-rate-limit';
import { generalRateLimit, type LimitValue } from '../config/rate-limits.ts';
import { AppError } from './errors.ts';

export function createGeneralLimiter(value: LimitValue = generalRateLimit): RateLimitRequestHandler {
  return rateLimit({
    windowMs: value.windowMs,
    limit: value.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (request) => ipKeyGenerator(request.ip ?? 'unknown'),
    handler: (_request, _response, next) => {
      next(new AppError('too_many_requests', 'Too many requests, try again later'));
    },
  });
}
