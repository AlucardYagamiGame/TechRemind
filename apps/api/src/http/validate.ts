import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { AppError, type ErrorFields } from './errors.ts';

export const rootFieldName = '_root';

function valueAtPath(data: unknown, path: readonly PropertyKey[]): unknown {
  let value = data;
  for (const key of path) {
    if (typeof value !== 'object' || value === null) return undefined;
    value = (value as Record<PropertyKey, unknown>)[key];
  }
  return value;
}

function fieldCode(issue: z.core.$ZodIssue, data: unknown): string {
  if (
    data !== undefined &&
    issue.path.length > 0 &&
    valueAtPath(data, issue.path) === undefined
  )
    return 'required';
  switch (issue.code) {
    case 'too_small':
      if (issue.origin === 'string')
        return issue.minimum === 1 || issue.minimum === 1n
          ? 'required'
          : 'too_short';
      return issue.origin === 'array' || issue.origin === 'set'
        ? 'too_few'
        : 'too_small';
    case 'too_big':
      if (issue.origin === 'string') return 'too_long';
      return issue.origin === 'array' || issue.origin === 'set'
        ? 'too_many'
        : 'too_big';
    case 'invalid_format':
      return issue.format === 'email' ? 'invalid_email' : 'invalid_format';
    case 'invalid_value':
      return 'invalid_value';
    case 'invalid_type':
      return 'invalid_type';
    case 'custom':
      return issue.message;
    default:
      return 'invalid';
  }
}

export function zodErrorToFields(
  error: z.ZodError,
  data: unknown,
): ErrorFields {
  const fields: ErrorFields = {};
  for (const issue of error.issues) {
    const name =
      issue.path.length === 0
        ? rootFieldName
        : issue.path.map(String).join('.');
    if (!(name in fields)) fields[name] = fieldCode(issue, data);
  }
  return fields;
}

export function validationError(error: z.ZodError, data: unknown): AppError {
  return new AppError(
    'validation_error',
    'Invalid request',
    zodErrorToFields(error, data),
  );
}

export function parseInput<Schema extends z.ZodType>(
  schema: Schema,
  data: unknown,
): z.output<Schema> {
  const result = schema.safeParse(data);
  if (!result.success) throw validationError(result.error, data);
  return result.data;
}

export function validateBody(schema: z.ZodType): RequestHandler {
  return (request, _response, next) => {
    request.body = parseInput(schema, request.body);
    next();
  };
}
