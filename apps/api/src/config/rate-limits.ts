// All limit values in one place. They are fixed constants, NOT environment variables
// (the only configurable limit is EMAIL_DAILY_LIMIT in config/env.ts).
// The limiter factories in auth/limiters.ts take these values as arguments, so tests can use small numbers.

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

export interface LimitValue {
  limit: number;
  windowMs: number;
}

export interface RateLimitValues {
  // POST /api/auth/login, key: IP + email. Counts 401 invalid_credentials and 403 email_not_verified.
  loginFailed: LimitValue;
  // POST /api/auth/login, key: IP + email. Counts only 403 email_not_verified.
  loginNotVerified: LimitValue;
  // POST /api/auth/register and POST /api/auth/resend-verification share the next three limiters.
  emailPerEmailCooldown: LimitValue;
  emailPerEmailHour: LimitValue;
  emailPerIpHour: LimitValue;
}

export const rateLimits: RateLimitValues = {
  loginFailed: { limit: 5, windowMs: 15 * MINUTE_MS },
  loginNotVerified: { limit: 3, windowMs: 15 * MINUTE_MS },
  emailPerEmailCooldown: { limit: 1, windowMs: 60 * SECOND_MS },
  emailPerEmailHour: { limit: 5, windowMs: HOUR_MS },
  emailPerIpHour: { limit: 5, windowMs: HOUR_MS },
};

// How long a Verification link works.
export const verificationLinkTtlHours = 24;

// General limit for every request under /api, per IP address (429 `too_many_requests`).
export const generalRateLimit: LimitValue = { limit: 120, windowMs: MINUTE_MS };
