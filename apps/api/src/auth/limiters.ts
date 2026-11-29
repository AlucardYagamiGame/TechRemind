// The five rate limiters of the auth endpoints (express-rate-limit, counters in memory) and their keys.
// This is the only place that knows the key format, so the reset after a successful verification
// uses exactly the same key as the login limiters.
//
// Wiring (part 2), after body parsing and Zod validation, so invalid requests are not counted:
//   login:                  validate -> limiters.loginFailed -> limiters.loginNotVerified -> handler
//   register and resend:    validate -> ...limiters.emailLimiters -> handler   (the SAME instances on both routes)
//
// Owner decisions: a request that a limiter itself refused (429) is never counted. A request that ends with 502
// (email_send_failed) or 503 (email_daily_limit_reached) is not counted either: no email was sent, so the User can
// press "Resend email" at once. Everything else that passed the limiters is counted, whatever the handler answers
// (also 409, so the answer never shows which emails exist).
import type { Request, Response } from 'express';
import rateLimit, { ipKeyGenerator, type RateLimitRequestHandler } from 'express-rate-limit';
import { rateLimits, type LimitValue, type RateLimitValues } from '../config/rate-limits.ts';
import { normalizeEmail } from '../domain/email.ts';
import { AppError } from '../http/errors.ts';

// What the login handler tells the limiters (through `res.locals`) about a failed login.
// Only these two count as failed attempts; a successful login, a 400, a 500 and a 429 do not.
export type LoginFailureKind = 'invalid_credentials' | 'email_not_verified';

export function markLoginFailure(response: Response, kind: LoginFailureKind): void {
  response.locals['loginFailure'] = kind;
}

function loginFailureOf(response: Response): LoginFailureKind | undefined {
  const kind: unknown = response.locals['loginFailure'];
  return kind === 'invalid_credentials' || kind === 'email_not_verified' ? kind : undefined;
}

// Set by the handler of every limiter below when it refuses a request.
function markRefused(response: Response): void {
  response.locals['refusedByLimiter'] = true;
}

function wasRefused(response: Response): boolean {
  return response.locals['refusedByLimiter'] === true;
}

// 502 and 503 are the only answers that mean "the email could not be sent" (see verification-service.ts).
// The status is read after the response, so the handlers need no mark.
function emailNotSent(response: Response): boolean {
  return response.statusCode === 502 || response.statusCode === 503;
}

// The email from the (already validated) body; '' when there is none.
function emailOf(request: Request): string {
  const body: unknown = request.body;
  if (typeof body === 'object' && body !== null && 'email' in body && typeof body.email === 'string') {
    return normalizeEmail(body.email);
  }
  return '';
}

function clientAddress(request: Request): string {
  return request.ip ?? 'unknown';
}

// IP + email. `ipKeyGenerator` puts IPv6 addresses of one /56 network on the same key.
export function loginKey(ip: string | undefined, email: string): string {
  return `${ipKeyGenerator(ip ?? 'unknown')}|${normalizeEmail(email)}`;
}

const tooManyAttempts = () => new AppError('too_many_attempts', 'Too many attempts, try again later');

interface LimiterSettings extends LimitValue {
  key: (request: Request) => string;
  // true = this request must NOT stay in the counter (express-rate-limit then decrements it after the response).
  notCounted: (response: Response) => boolean;
}

function createLimiter(settings: LimiterSettings): RateLimitRequestHandler {
  return rateLimit({
    windowMs: settings.windowMs,
    limit: settings.limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: settings.key,
    // The library calls `requestWasSuccessful` after the response and decrements when it returns true.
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
  // The three email limiters in the order they must run, shared by register and resend:
  // router.post('/register', ...limiters.emailLimiters, handler)
  emailLimiters: RateLimitRequestHandler[];
  // Resets both login counters for the exact key IP + email (after a successful verification).
  // Counters of other IP addresses for the same email just expire.
  resetLoginCounters: (ip: string | undefined, email: string) => Promise<void>;
}

// One instance of each limiter per call: the app creates them once at start, tests create them with small values.
export function createLimiters(values: RateLimitValues = rateLimits): Limiters {
  const loginKeyOf = (request: Request) => loginKey(clientAddress(request), emailOf(request));

  // A login counts when the handler marked a failure; 429s and successes carry no mark, so they are not counted.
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

  // Email limiters count every request that was not refused and where an email was not given up on (502, 503).
  const emailKey = (request: Request) => emailOf(request);
  const emailNotCounted = (response: Response) => wasRefused(response) || emailNotSent(response);
  const emailPerEmailCooldown = createLimiter({ ...values.emailPerEmailCooldown, key: emailKey, notCounted: emailNotCounted });
  const emailPerEmailHour = createLimiter({ ...values.emailPerEmailHour, key: emailKey, notCounted: emailNotCounted });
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
      await Promise.all([loginFailed.resetKey(key), loginNotVerified.resetKey(key)]);
    },
  };
}
