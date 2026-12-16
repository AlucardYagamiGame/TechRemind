import { z } from 'zod';
import { normalizeEmail } from '../domain/email.ts';

const email = z.string().transform(normalizeEmail).pipe(z.email().max(254));
const language = z.enum(['uk', 'en']);

export const requestCodeSchema = z.object({
  email,
  language,
  attemptId: z.uuid().optional(),
  turnstileToken: z.string().max(2048).optional(),
});

export const checkCodeSchema = z.object({
  attemptId: z.uuid(),
  code: z.string().regex(/^\d{6}$/),
});

export const completeRegistrationSchema = checkCodeSchema.extend({
  password: z.string().min(8).max(128),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
});

export const avatarSchema = z.object({
  version: z.number().int().positive().max(99_999_999_999),
});

export type RequestCodeInput = z.output<typeof requestCodeSchema>;
export type CheckCodeInput = z.output<typeof checkCodeSchema>;
export type CompleteRegistrationInput = z.output<
  typeof completeRegistrationSchema
>;
export type LoginInput = z.output<typeof loginSchema>;
