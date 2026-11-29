// Zod schemas of the auth request bodies. The error codes of `fields` come from http/validate.ts
// (`required`, `invalid_email`, `too_long`, `too_short`, `invalid_value`).
import { z } from 'zod';
import { normalizeEmail } from '../domain/email.ts';

// Trimmed and lowercased first, then checked (at most 254 characters, like the database column and the RFC).
const email = z.string().transform(normalizeEmail).pipe(z.email().max(254));
const language = z.enum(['uk', 'en']);

export const registerSchema = z.object({
  email,
  password: z.string().min(8).max(128),
  // The interface language: used for the text of the email.
  language,
});

export const resendVerificationSchema = z.object({ email, language });

export const verifyEmailSchema = z.object({ token: z.string().min(1).max(200) });

// Login does not check the minimum length: a wrong or short password is just "invalid credentials".
export const loginSchema = z.object({ email, password: z.string().min(1).max(128) });

export type RegisterInput = z.output<typeof registerSchema>;
export type ResendVerificationInput = z.output<typeof resendVerificationSchema>;
export type VerifyEmailInput = z.output<typeof verifyEmailSchema>;
export type LoginInput = z.output<typeof loginSchema>;
