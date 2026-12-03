import { z } from 'zod';

const count = z.number().int().min(0).max(1000);

export const saveHistorySchema = z
  .object({
    mode: z.enum(['self_check', 'quiz']),
    topicSlugs: z.array(z.string().min(1).max(100)).min(1).max(50),
    knownCount: count,
    unknownCount: count,
    forReviewCount: count,
    skippedCount: count,
  })
  .refine(
    (input) =>
      input.knownCount +
        input.unknownCount +
        input.forReviewCount +
        input.skippedCount >
      0,
    {
      path: ['skippedCount'],
      message: 'A Session has at least one Question',
    },
  );

export type SaveHistoryInput = z.output<typeof saveHistorySchema>;

export const historyParamsSchema = z.object({
  id: z.uuid(),
});
