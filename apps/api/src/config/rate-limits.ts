const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

export interface LimitValue {
  limit: number;
  windowMs: number;
}

export interface RateLimitValues {
  loginFailed: LimitValue;
  emailPerEmailCooldown: LimitValue;
  emailPerEmailHour: LimitValue;
}

export const rateLimits: RateLimitValues = {
  loginFailed: { limit: 5, windowMs: 15 * MINUTE_MS },
  emailPerEmailCooldown: { limit: 1, windowMs: 60 * SECOND_MS },
  emailPerEmailHour: { limit: 5, windowMs: HOUR_MS },
};

export const verificationCodeTtlMinutes = 15;
export const verificationCodeMaxFailedAttempts = 5;

export const generalRateLimit: LimitValue = { limit: 120, windowMs: MINUTE_MS };

export const contactRateLimit: LimitValue = { limit: 3, windowMs: HOUR_MS };

export const avatarRateLimit: LimitValue = { limit: 20, windowMs: HOUR_MS };

export const sessionsRateLimit: LimitValue = { limit: 60, windowMs: MINUTE_MS };

export const translateRateLimit: LimitValue = { limit: 10, windowMs: HOUR_MS };

export const collectionsRateLimit: LimitValue = {
  limit: 60,
  windowMs: MINUTE_MS,
};

export const aiCleanRateLimit: LimitValue = { limit: 10, windowMs: HOUR_MS };

export const aiCleanAppRateLimit: LimitValue = {
  limit: 5,
  windowMs: MINUTE_MS,
};

export const aiCleanDefaultDailyLimit = 100;
