// API error codes -> text keys. The UI shows its own text for a code, never the server's `message`.
import type { ErrorCode } from '../../../api/src/http/errors.ts';
import type { MessageKey } from './en.ts';

// `network_error`: the request did not reach the server. `unknown`: an answer the app does not understand.
export type ClientErrorCode = ErrorCode | 'network_error' | 'unknown';

// A new error code in the API is a compile error here until it gets a text.
const errorKeys: Record<ClientErrorCode, MessageKey> = {
  validation_error: 'errors.validation_error',
  invalid_credentials: 'errors.invalid_credentials',
  email_not_verified: 'errors.email_not_verified',
  email_taken: 'errors.email_taken',
  invalid_or_expired_link: 'errors.invalid_or_expired_link',
  too_many_attempts: 'errors.too_many_attempts',
  too_many_requests: 'errors.too_many_requests',
  email_send_failed: 'errors.email_send_failed',
  email_daily_limit_reached: 'errors.email_daily_limit_reached',
  network_error: 'errors.network_error',
  unknown: 'errors.unknown',
  // The auth screens cannot get these.
  quiz_not_enabled: 'errors.unknown',
  unauthorized: 'errors.unknown',
  forbidden_origin: 'errors.unknown',
  not_found: 'errors.unknown',
  payload_too_large: 'errors.unknown',
  internal_error: 'errors.unknown',
};

export function errorKey(code: ClientErrorCode): MessageKey {
  return errorKeys[code] ?? 'errors.unknown';
}

// The text of a wrong field (`fields` of a validation_error, or the same check made in the browser).
export function fieldErrorKey(field: 'email' | 'password', code: string): MessageKey {
  if (field === 'email') return 'auth.field.invalidEmail';
  return code === 'too_long' ? 'auth.field.passwordTooLong' : 'auth.field.passwordTooShort';
}
