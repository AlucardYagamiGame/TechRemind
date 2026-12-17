import { z } from 'zod';
import { collectionTitleMaxLength } from '../config/collection-limits.ts';

export const collectionParamsSchema = z.object({
  id: z.uuid(),
});

export const collectionTitleSchema = z.strictObject({
  title: z.string().trim().min(1).max(collectionTitleMaxLength),
});

export type CollectionTitleInput = z.output<typeof collectionTitleSchema>;
