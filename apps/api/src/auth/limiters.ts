import type { Request, Response } from 'express';
import rateLimit, {
  ipKeyGenerator,
  type RateLimitRequestHandler,
} from 'express-rate-limit';
import {
  rateLimits,
  type LimitValue,
  type RateLimitValues,
} from '../config/rate-limits.ts';
import { normalizeEmail } from '../domain/email.ts';
import { AppError } from '../http/errors.ts';

export type LoginFailureKind = 'invalid_credentials' | 'email_not_verified';

export function markLoginFailure(
  response: Response,
  kind: LoginFailureKind,
): void {
  response.locals['loginFailure'] = kind;
}

function loginFailureOf(response: Response): LoginFailureKind | undefined {
  const kind: unknown = response.locals['loginFailure'];
  return kind === 'invalid_credentials' || kind === 'email_not_verified'
    ? kind
    : undefined;
}

function markRefused(response: Response): void {
  response.locals['refusedByLimiter'] = true;
}

function wasRefused(response: Response): boolean {
  return response.locals['refusedByLimiter'] === true;
}

function emailNotSent(response: Response): boolean {
  return response.statusCode === 502 || response.statusCode === 503;
}

function emailOf(request: Request): string {
  const body: unknown = request.body;
  if (
    typeof body === 'object' &&
    body !== null &&
    'email' in body &&
    typeof body.email === 'string'
  ) {
    return normalizeEmail(body.email);
  }
  return '';
}

function clientAddress(request: Request): string {
  return request.ip ?? 'unknown';
}

export function loginKey(ip: string | undefined, email: string): string {
  return `${ipKeyGenerator(ip ?? 'unknown')}|${normalizeEmail(email)}`;
}

const tooManyAttempts = () =>
  new AppError('too_many_attempts', 'Too many attempts, try again later');

interface LimiterSettings extends LimitValue {
  key: (request: Request) => string;
  notCounted: (response: Response) => boolean;
}

function createLimiter(settings: LimiterSettings): RateLimitRequestHandler {
  return rateLimit({
    windowMs: settings.windowMs,
    limit: settings.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: settings.key,
    skipSuccessfulRequests: true,
    requestWasSuccessful: (_request, response) => settings.notCounted(response),
    handler: (_request, response, next) => {
      markRefused(response);
      next(tooManyAttempts());
    },
  });
}

export interface Limiters {
  loginFailed: RateLimitRequestHandler;
  loginNotVerified: RateLimitRequestHandler;
  emailPerEmailCooldown: RateLimitRequestHandler;
  emailPerEmailHour: RateLimitRequestHandler;
  emailPerIpHour: RateLimitRequestHandler;
  emailLimiters: RateLimitRequestHandler[];
  resetLoginCounters: (ip: string | undefined, email: string) => Promise<void>;
}

export function createLimiters(values: RateLimitValues = rateLimits): Limiters {
  const loginKeyOf = (request: Request) =>
    loginKey(clientAddress(request), emailOf(request));

  const loginFailed = createLimiter({
    ...values.loginFailed,
    key: loginKeyOf,
    notCounted: (response) => loginFailureOf(response) === undefined,
  });
  const loginNotVerified = createLimiter({
    ...values.loginNotVerified,
    key: loginKeyOf,
    notCounted: (response) => loginFailureOf(response) !== 'email_not_verified',
  });

  const emailKey = (request: Request) => emailOf(request);
  const emailNotCounted = (response: Response) =>
    wasRefused(response) || emailNotSent(response);
  const emailPerEmailCooldown = createLimiter({
    ...values.emailPerEmailCooldown,
    key: emailKey,
    notCounted: emailNotCounted,
  });
  const emailPerEmailHour = createLimiter({
    ...values.emailPerEmailHour,
    key: emailKey,
    notCounted: emailNotCounted,
  });
  const emailPerIpHour = createLimiter({
    ...values.emailPerIpHour,
    key: (request) => ipKeyGenerator(clientAddress(request)),
    notCounted: emailNotCounted,
  });

  return {
    loginFailed,
    loginNotVerified,
    emailPerEmailCooldown,
    emailPerEmailHour,
    emailPerIpHour,
    emailLimiters: [emailPerEmailCooldown, emailPerEmailHour, emailPerIpHour],
    async resetLoginCounters(ip, email) {
      const key = loginKey(ip, email);
      await Promise.all([
        loginFailed.resetKey(key),
        loginNotVerified.resetKey(key),
      ]);
    },
  };
}
