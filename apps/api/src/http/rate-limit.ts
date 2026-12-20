import rateLimit, {
  ipKeyGenerator,
  type RateLimitRequestHandler,
} from 'express-rate-limit';
import {
  aiCleanAppRateLimit,
  aiCleanRateLimit,
  avatarRateLimit,
  DAY_MS,
  collectionsRateLimit,
  contactRateLimit,
  generalRateLimit,
  sessionsRateLimit,
  translateRateLimit,
  type LimitValue,
} from '../config/rate-limits.ts';
import type { UserLocals } from './authentication-middleware.ts';
import { AppError, type ErrorCode } from './errors.ts';

function createIpLimiter(value: LimitValue): RateLimitRequestHandler {
  return rateLimit({
    windowMs: value.windowMs,
    limit: value.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (request) => ipKeyGenerator(request.ip ?? 'unknown'),
    handler: (_request, _response, next) => {
      next(
        new AppError('too_many_requests', 'Too many requests, try again later'),
      );
    },
  });
}

export function createGeneralLimiter(
  value: LimitValue = generalRateLimit,
): RateLimitRequestHandler {
  return createIpLimiter(value);
}

function createUserLimiter(value: LimitValue): RateLimitRequestHandler {
  return rateLimit({
    windowMs: value.windowMs,
    limit: value.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (_request, response) =>
      (response.locals as UserLocals).userId ?? 'unknown',
    handler: (_request, _response, next) => {
      next(
        new AppError('too_many_requests', 'Too many requests, try again later'),
      );
    },
  });
}

function createAppLimiter(
  value: LimitValue,
  code: ErrorCode,
  message: string,
): RateLimitRequestHandler {
  return rateLimit({
    windowMs: value.windowMs,
    limit: value.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: () => 'app',
    handler: (_request, _response, next) => {
      next(new AppError(code, message));
    },
  });
}

export function createAiCleanLimiters(
  dailyLimit: number,
  perAccount: LimitValue = aiCleanRateLimit,
  perMinute: LimitValue = aiCleanAppRateLimit,
): RateLimitRequestHandler[] {
  return [
    createUserLimiter(perAccount),
    createAppLimiter(
      perMinute,
      'too_many_requests',
      'Too many requests, try again later',
    ),
    createAppLimiter(
      { limit: dailyLimit, windowMs: DAY_MS },
      'ai_daily_limit_reached',
      'AI fixes are used up for today, try again tomorrow',
    ),
  ];
}

export function createContactLimiter(
  value: LimitValue = contactRateLimit,
): RateLimitRequestHandler {
  return createUserLimiter(value);
}

export function createAvatarLimiter(
  value: LimitValue = avatarRateLimit,
): RateLimitRequestHandler {
  return createUserLimiter(value);
}

export function createTranslateLimiter(
  value: LimitValue = translateRateLimit,
): RateLimitRequestHandler {
  return createUserLimiter(value);
}

export function createCollectionsLimiter(
  value: LimitValue = collectionsRateLimit,
): RateLimitRequestHandler {
  return createUserLimiter(value);
}

export function createSessionsLimiter(
  value: LimitValue = sessionsRateLimit,
): RateLimitRequestHandler {
  return createIpLimiter(value);
}
