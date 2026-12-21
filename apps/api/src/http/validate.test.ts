import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AppError } from './errors.ts';
import { parseInput, validateBody } from './validate.ts';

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

  it('maps a missing field to "required"', () => {
    expect(fieldsOf({ password: '12345678', language: 'en' })).toEqual({
      email: 'required',
    });
  });

  it('reports every invalid field', () => {
    expect(fieldsOf({})).toEqual({
      email: 'required',
      password: 'required',
      language: 'required',
    });
  });
});

describe('validateBody', () => {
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
