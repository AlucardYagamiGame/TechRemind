import { describe, expect, it } from 'vitest';
import { errorStatusByCode, type ErrorCode } from './errors.ts';

describe('AppError', () => {
  it('has the statuses from decisions.md for every code', () => {
    const expected: Record<ErrorCode, number> = {
      validation_error: 400,
      invalid_credentials: 401,
      email_taken: 409,
      duplicate_question: 409,
      limit_reached: 409,
      title_taken: 409,
      payload_too_large: 413,
      too_many_attempts: 429,
      too_many_requests: 429,
      unauthorized: 401,
      forbidden_origin: 403,
      not_found: 404,
      quiz_not_enabled: 400,
      internal_error: 500,
      forbidden: 403,
      invalid_or_expired_code: 400,
      email_send_failed: 502,
      email_daily_limit_reached: 503,
      captcha_failed: 400,
      captcha_unavailable: 503,
      avatar_unavailable: 503,
      ai_failed: 502,
      ai_unavailable: 503,
      ai_daily_limit_reached: 503,
      translation_failed: 502,
      translation_unavailable: 503,
    };
    expect(errorStatusByCode).toEqual(expected);
  });
});
