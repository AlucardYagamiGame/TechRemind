import { z } from 'zod';

const topicSlugs = z
  .array(z.string().min(1).max(100))
  .min(1)
  .max(20)
  .refine((slugs) => new Set(slugs).size === slugs.length, 'duplicate');

export const createSessionSchema = z.object({
  mode: z.enum(['self_check', 'quiz']),
  topicSlugs,
  count: z.number().int().min(1).max(500),
});

export const shortcutSessionSchema = z.object({
  kind: z.enum(['warmup', 'review']),
});

export type CreateSessionInput = z.output<typeof createSessionSchema>;

export type ShortcutSessionInput = z.output<typeof shortcutSessionSchema>;
