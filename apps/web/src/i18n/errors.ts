import type { ErrorCode } from '../../../api/src/http/errors.ts';
import type { MessageKey } from './en.ts';

export type ClientErrorCode = ErrorCode | 'network_error' | 'unknown';

const errorKeys: Record<ClientErrorCode, MessageKey> = {
  validation_error: 'errors.validation_error',
  invalid_credentials: 'errors.invalid_credentials',
  email_taken: 'errors.email_taken',
  invalid_or_expired_code: 'errors.invalid_or_expired_code',
  too_many_attempts: 'errors.too_many_attempts',
  too_many_requests: 'errors.too_many_requests',
  email_send_failed: 'errors.email_send_failed',
  email_daily_limit_reached: 'errors.email_daily_limit_reached',
  captcha_failed: 'errors.captcha_failed',
  captcha_unavailable: 'errors.captcha_unavailable',
  avatar_unavailable: 'errors.avatar_unavailable',
  ai_failed: 'errors.ai_failed',
  ai_unavailable: 'errors.ai_unavailable',
  ai_daily_limit_reached: 'errors.ai_daily_limit_reached',
  translation_failed: 'errors.translation_failed',
  translation_unavailable: 'errors.translation_unavailable',
  network_error: 'errors.network_error',
  unknown: 'errors.unknown',
  quiz_not_enabled: 'errors.quiz_not_enabled',
  unauthorized: 'errors.unknown',
  forbidden_origin: 'errors.unknown',
  forbidden: 'errors.unknown',
  duplicate_question: 'errors.duplicate_question',
  limit_reached: 'errors.limit_reached',
  title_taken: 'errors.title_taken',
  not_found: 'errors.unknown',
  payload_too_large: 'errors.unknown',
  internal_error: 'errors.unknown',
};

export function errorKey(code: ClientErrorCode): MessageKey {
  return errorKeys[code] ?? 'errors.unknown';
}

export function fieldErrorKey(
  field: 'email' | 'password',
  code: string,
): MessageKey {
  if (field === 'email') return 'auth.field.invalidEmail';
  return code === 'too_long'
    ? 'auth.field.passwordTooLong'
    : 'auth.field.passwordTooShort';
}
