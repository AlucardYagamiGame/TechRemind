import { z } from 'zod';

const isUnique = (values: string[]) => new Set(values).size === values.length;

const topicSlugs = z
  .array(z.string().min(1).max(100))
  .max(20)
  .refine(isUnique, 'duplicate')
  .default([]);

const collectionIds = z
  .array(z.uuid())
  .max(20)
  .refine(isUnique, 'duplicate')
  .default([]);

export const createSessionSchema = z
  .object({
    mode: z.enum(['self_check', 'quiz']),
    topicSlugs,
    collectionIds,
    count: z.number().int().min(1).max(500),
  })
  .superRefine((value, ctx) => {
    if (value.topicSlugs.length + value.collectionIds.length === 0)
      ctx.addIssue({
        code: 'custom',
        path: ['topicSlugs'],
        message: 'too_few',
      });
    if (value.mode === 'quiz' && value.collectionIds.length > 0)
      ctx.addIssue({
        code: 'custom',
        path: ['collectionIds'],
        message: 'invalid_value',
      });
  });

export const shortcutSessionSchema = z.object({
  kind: z.enum(['warmup', 'review']),
});

export type CreateSessionInput = z.output<typeof createSessionSchema>;

export type CreateSessionRequest = z.input<typeof createSessionSchema>;

export type ShortcutSessionInput = z.output<typeof shortcutSessionSchema>;
