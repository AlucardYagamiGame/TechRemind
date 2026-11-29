// The one error type of the API. Every error response has the shape
// { "error": { "code": string, "message": string, "fields"?: { [fieldName]: string } } } (see decisions.md "Error format").

// One HTTP status per code. The UI translates `code`; `message` is English, for developers and logs.
export const errorStatusByCode = {
  validation_error: 400,
  quiz_not_enabled: 400,
  invalid_or_expired_link: 400,
  invalid_credentials: 401,
  unauthorized: 401,
  forbidden_origin: 403,
  email_not_verified: 403,
  not_found: 404,
  email_taken: 409,
  payload_too_large: 413,
  too_many_attempts: 429,
  too_many_requests: 429,
  internal_error: 500,
  email_send_failed: 502,
  email_daily_limit_reached: 503,
} as const;

export type ErrorCode = keyof typeof errorStatusByCode;

// field name -> code (for example `password: "too_short"`). Used only for `validation_error`.
export type ErrorFields = Record<string, string>;

export interface ErrorBody {
  error: { code: ErrorCode; message: string; fields?: ErrorFields };
}

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fields: ErrorFields | undefined;

  // Plain assignments (no parameter properties): Node.js runs the .ts files directly.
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
