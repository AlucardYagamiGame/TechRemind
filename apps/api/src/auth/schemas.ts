import { z } from 'zod';
import { normalizeEmail } from '../domain/email.ts';

const email = z.string().transform(normalizeEmail).pipe(z.email().max(254));
const language = z.enum(['uk', 'en']);

export const registerSchema = z.object({
  email,
  password: z.string().min(8).max(128),
  language,
});

export const resendVerificationSchema = z.object({ email, language });

export const verifyEmailSchema = z.object({
  token: z.string().min(1).max(200),
});

export const requestCodeSchema = z.object({
  email,
  language,
  attemptId: z.uuid().optional(),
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

export type RegisterInput = z.output<typeof registerSchema>;
export type ResendVerificationInput = z.output<typeof resendVerificationSchema>;
export type VerifyEmailInput = z.output<typeof verifyEmailSchema>;
export type RequestCodeInput = z.output<typeof requestCodeSchema>;
export type CheckCodeInput = z.output<typeof checkCodeSchema>;
export type CompleteRegistrationInput = z.output<
  typeof completeRegistrationSchema
>;
export type LoginInput = z.output<typeof loginSchema>;
