export const errorStatusByCode = {
  validation_error: 400,
  quiz_not_enabled: 400,
  invalid_or_expired_code: 400,
  captcha_failed: 400,
  invalid_credentials: 401,
  unauthorized: 401,
  forbidden_origin: 403,
  forbidden: 403,
  not_found: 404,
  email_taken: 409,
  duplicate_question: 409,
  limit_reached: 409,
  title_taken: 409,
  payload_too_large: 413,
  too_many_attempts: 429,
  too_many_requests: 429,
  internal_error: 500,
  email_send_failed: 502,
  ai_failed: 502,
  translation_failed: 502,
  email_daily_limit_reached: 503,
  captcha_unavailable: 503,
  avatar_unavailable: 503,
  ai_unavailable: 503,
  ai_daily_limit_reached: 503,
  translation_unavailable: 503,
} as const;

export type ErrorCode = keyof typeof errorStatusByCode;

export type ErrorFields = Record<string, string>;

export interface ErrorBody {
  error: { code: ErrorCode; message: string; fields?: ErrorFields };
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields: ErrorFields | undefined;

  constructor(code: ErrorCode, message: string, fields?: ErrorFields) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = errorStatusByCode[code];
    this.fields = fields;
  }
}

export function errorBody(error: AppError): ErrorBody {
  return {
    error: {
      code: error.code,
      message: error.message,
      ...(error.fields ? { fields: error.fields } : {}),
    },
  };
}
