import { describe, expect, it } from 'vitest';
import {
  generalRateLimit,
  rateLimits,
  sessionsRateLimit,
  verificationLinkTtlHours,
} from './rate-limits.ts';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

describe('rate-limits', () => {
  it('has the login limits', () => {
    expect(rateLimits.loginFailed).toEqual({ limit: 5, windowMs: 15 * MINUTE });
    expect(rateLimits.loginNotVerified).toEqual({
      limit: 3,
      windowMs: 15 * MINUTE,
    });
  });

  it('has the email limits', () => {
    expect(rateLimits.emailPerEmailCooldown).toEqual({
      limit: 1,
      windowMs: 60 * 1000,
    });
    expect(rateLimits.emailPerEmailHour).toEqual({ limit: 5, windowMs: HOUR });
    expect(rateLimits.emailPerIpHour).toEqual({ limit: 5, windowMs: HOUR });
  });

  it('has the general limit of 120 requests per minute per IP', () => {
    expect(generalRateLimit).toEqual({ limit: 120, windowMs: MINUTE });
  });

  it('has the Session limit of 60 requests per minute per IP', () => {
    expect(sessionsRateLimit).toEqual({ limit: 60, windowMs: MINUTE });
  });

  it('has the Verification link lifetime', () => {
    expect(verificationLinkTtlHours).toBe(24);
  });
});
