import { describe, expect, it } from 'vitest';
import { en, type MessageKey } from './en.ts';
import { errorKey, fieldErrorKey } from './errors.ts';
import { translate } from './I18nContext.ts';
import { uk } from './uk.ts';

const keys = Object.keys(en) as MessageKey[];
const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe('dictionaries', () => {
  it('have the same keys, no empty texts and the same placeholders', () => {
    expect(Object.keys(uk).sort()).toEqual([...keys].sort());
    for (const key of keys) {
      expect(en[key].trim(), key).not.toBe('');
      expect(uk[key].trim(), key).not.toBe('');
      expect(placeholders(uk[key]), key).toEqual(placeholders(en[key]));
    }
  });
});

describe('translate', () => {
  it('fills placeholders and keeps the ones without a value', () => {
    expect(translate('en', 'auth.code.resendCountdown', { time: '42 s' })).toBe(
      'Resend code in 42 s',
    );
    expect(translate('uk', 'auth.code.text')).toContain('{email}');
  });
});

describe('error texts', () => {
  it('maps API codes and field codes to keys', () => {
    expect(errorKey('too_many_requests')).toBe('errors.too_many_requests');
    expect(errorKey('quiz_not_enabled')).toBe('errors.quiz_not_enabled');
    expect(errorKey('title_taken')).toBe('errors.title_taken');
    expect(errorKey('duplicate_question')).toBe('errors.duplicate_question');
    expect(errorKey('limit_reached')).toBe('errors.limit_reached');
    expect(errorKey('internal_error')).toBe('errors.unknown');
    expect(fieldErrorKey('email', 'required')).toBe('auth.field.invalidEmail');
    expect(fieldErrorKey('password', 'too_long')).toBe(
      'auth.field.passwordTooLong',
    );
    expect(fieldErrorKey('password', 'required')).toBe(
      'auth.field.passwordTooShort',
    );
  });
});
