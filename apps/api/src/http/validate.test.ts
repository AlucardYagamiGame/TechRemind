import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AppError } from './errors.ts';
import {
  parseInput,
  rootFieldName,
  validateBody,
  zodErrorToFields,
} from './validate.ts';

const schema = z.object({
  email: z.email().max(254),
  password: z.string().min(8).max(128),
  language: z.enum(['uk', 'en']),
  token: z.string().min(1).optional(),
});

function fieldsOf(data: unknown) {
  try {
    parseInput(schema, data);
  } catch (error) {
    expect(error).toBeInstanceOf(AppError);
    const appError = error as AppError;
    expect(appError.code).toBe('validation_error');
    expect(appError.status).toBe(400);
    return appError.fields;
  }
  throw new Error('expected a validation error');
}

describe('parseInput', () => {
  it('returns the parsed value', () => {
    expect(
      parseInput(schema, {
        email: 'a@b.co',
        password: '12345678',
        language: 'uk',
      }),
    ).toEqual({
      email: 'a@b.co',
      password: '12345678',
      language: 'uk',
    });
  });

  it('applies the transformations of the schema', () => {
    const trimmed = z.object({ email: z.string().trim().toLowerCase() });
    expect(parseInput(trimmed, { email: '  A@B.CO ' })).toEqual({
      email: 'a@b.co',
    });
  });

  it('maps a missing field to "required"', () => {
    expect(fieldsOf({ password: '12345678', language: 'en' })).toEqual({
      email: 'required',
    });
  });

  it('maps a short password to "too_short" and a long one to "too_long"', () => {
    expect(
      fieldsOf({ email: 'a@b.co', password: '1234567', language: 'en' }),
    ).toEqual({ password: 'too_short' });
    expect(
      fieldsOf({ email: 'a@b.co', password: 'x'.repeat(129), language: 'en' }),
    ).toEqual({
      password: 'too_long',
    });
  });

  it('maps a bad email to "invalid_email" and an unknown enum value to "invalid_value"', () => {
    expect(
      fieldsOf({ email: 'not-an-email', password: '12345678', language: 'de' }),
    ).toEqual({
      email: 'invalid_email',
      language: 'invalid_value',
    });
  });

  it('maps a wrong type to "invalid_type" and an empty required string to "required"', () => {
    expect(
      fieldsOf({ email: 42, password: '12345678', language: 'en' }),
    ).toEqual({ email: 'invalid_type' });
    expect(
      fieldsOf({
        email: 'a@b.co',
        password: '12345678',
        language: 'en',
        token: '',
      }),
    ).toEqual({
      token: 'required',
    });
  });

  it('reports every invalid field', () => {
    expect(fieldsOf({})).toEqual({
      email: 'required',
      password: 'required',
      language: 'required',
    });
  });

  it('reports a body that is not an object under the root key', () => {
    expect(fieldsOf('text')).toEqual({ [rootFieldName]: 'invalid_type' });
    expect(fieldsOf(undefined)).toEqual({ [rootFieldName]: 'invalid_type' });
    expect(fieldsOf(null)).toEqual({ [rootFieldName]: 'invalid_type' });
  });

  it('uses dotted names for nested fields and array limits', () => {
    const nested = z.object({
      topicSlugs: z.array(z.string()).min(1).max(2),
      user: z.object({ age: z.number().min(18) }),
    });
    const result = nested.safeParse({ topicSlugs: [], user: { age: 3 } });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        zodErrorToFields(result.error, { topicSlugs: [], user: { age: 3 } }),
      ).toEqual({
        topicSlugs: 'too_few',
        'user.age': 'too_small',
      });
    }
    const tooMany = nested.safeParse({
      topicSlugs: ['a', 'b', 'c'],
      user: { age: 20 },
    });
    expect(tooMany.success).toBe(false);
    if (!tooMany.success) {
      expect(zodErrorToFields(tooMany.error, undefined)).toEqual({
        topicSlugs: 'too_many',
      });
    }
  });

  it('uses the message of a custom issue as the code', () => {
    const custom = z.object({
      value: z.string().refine((text) => text === 'ok', { message: 'not_ok' }),
    });
    const result = custom.safeParse({ value: 'bad' });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(zodErrorToFields(result.error, { value: 'bad' })).toEqual({
        value: 'not_ok',
      });
  });
});

describe('validateBody', () => {
  it('replaces the body with the parsed value and calls next without an error', () => {
    const request = { body: { email: '  A@B.CO ' } };
    const next = vi.fn();
    validateBody(z.object({ email: z.string().trim().toLowerCase() }))(
      request as never,
      {} as never,
      next,
    );
    expect(request.body).toEqual({ email: 'a@b.co' });
    expect(next).toHaveBeenCalledWith();
  });

  it('throws the validation error for an invalid body (Express 5 sends it to the error middleware)', () => {
    const request = { body: {} };
    expect(() =>
      validateBody(z.object({ email: z.string() }))(
        request as never,
        {} as never,
        vi.fn(),
      ),
    ).toThrow(AppError);
  });
});
