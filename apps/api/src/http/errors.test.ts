import { describe, expect, it } from 'vitest';
import {
  AppError,
  errorBody,
  errorStatusByCode,
  type ErrorCode,
} from './errors.ts';

describe('AppError', () => {
  it('takes its HTTP status from the code', () => {
    const error = new AppError('email_not_verified', 'Email is not verified');
    expect(error).toBeInstanceOf(Error);
    expect(error.code).toBe('email_not_verified');
    expect(error.status).toBe(403);
    expect(error.message).toBe('Email is not verified');
    expect(error.fields).toBeUndefined();
  });

  it('keeps the fields', () => {
    const error = new AppError('validation_error', 'Invalid request', {
      password: 'too_short',
    });
    expect(error.fields).toEqual({ password: 'too_short' });
  });

  it('has the statuses from decisions.md for every code', () => {
    const expected: Record<ErrorCode, number> = {
      validation_error: 400,
      invalid_credentials: 401,
      email_taken: 409,
      payload_too_large: 413,
      too_many_attempts: 429,
      too_many_requests: 429,
      unauthorized: 401,
      forbidden_origin: 403,
      not_found: 404,
      quiz_not_enabled: 400,
      internal_error: 500,
      email_not_verified: 403,
      forbidden: 403,
      invalid_or_expired_link: 400,
      invalid_or_expired_code: 400,
      email_send_failed: 502,
      email_daily_limit_reached: 503,
    };
    expect(errorStatusByCode).toEqual(expected);
  });
});

describe('errorBody', () => {
  it('builds { error: { code, message } } without fields when there are none', () => {
    expect(errorBody(new AppError('not_found', 'Not found'))).toEqual({
      error: { code: 'not_found', message: 'Not found' },
    });
    expect(
      'fields' in errorBody(new AppError('not_found', 'Not found')).error,
    ).toBe(false);
  });

  it('adds fields when present', () => {
    expect(
      errorBody(
        new AppError('validation_error', 'Invalid request', {
          email: 'invalid_email',
        }),
      ),
    ).toEqual({
      error: {
        code: 'validation_error',
        message: 'Invalid request',
        fields: { email: 'invalid_email' },
      },
    });
  });
});
