import { z } from 'zod';

export const contactMessageMinLength = 10;
export const contactMessageMaxLength = 450;

export const contactSchema = z.object({
  topic: z.enum(['support', 'feedback']),
  message: z
    .string()
    .trim()
    .min(contactMessageMinLength)
    .max(contactMessageMaxLength),
});

export type ContactInput = z.output<typeof contactSchema>;
