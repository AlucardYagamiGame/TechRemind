import { z } from 'zod';

export const progressParamsSchema = z.object({
  questionId: z.uuid(),
});

export const saveProgressSchema = z.object({
  status: z.enum(['known', 'unknown', 'for_review']),
});

export type SaveProgressInput = z.output<typeof saveProgressSchema>;
