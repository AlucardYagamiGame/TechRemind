import { z } from 'zod';
import {
  aiCleanContentMaxLength,
  collectionFieldMaxLength,
  importContentMaxLength,
  collectionTitleMaxLength,
} from '../config/collection-limits.ts';

export const collectionParamsSchema = z.object({
  id: z.uuid(),
});

export const collectionTitleSchema = z.strictObject({
  title: z.string().trim().min(1).max(collectionTitleMaxLength),
});

export type CollectionTitleInput = z.output<typeof collectionTitleSchema>;

const languages = ['uk', 'en'] as const;

const text = z.string().trim().max(collectionFieldMaxLength);
const localizedText = z.strictObject({ uk: text, en: text });

export const questionParamsSchema = z.object({
  id: z.uuid(),
  questionId: z.uuid(),
});

export const questionBodySchema = z
  .strictObject({
    prompt: localizedText,
    answer: localizedText,
    explanation: localizedText.optional(),
  })
  .superRefine((value, ctx) => {
    let completeLanguages = 0;
    for (const language of languages) {
      const prompt = value.prompt[language];
      const answer = value.answer[language];
      const explanation = value.explanation?.[language] ?? '';
      if (prompt !== '' && answer === '')
        ctx.addIssue({
          code: 'custom',
          path: ['answer', language],
          message: 'required',
        });
      if (answer !== '' && prompt === '')
        ctx.addIssue({
          code: 'custom',
          path: ['prompt', language],
          message: 'required',
        });
      if (explanation !== '' && prompt === '')
        ctx.addIssue({
          code: 'custom',
          path: ['explanation', language],
          message: 'invalid',
        });
      if (prompt !== '' && answer !== '') completeLanguages += 1;
    }
    if (completeLanguages === 0)
      ctx.addIssue({ code: 'custom', path: ['prompt'], message: 'required' });
  });

export type QuestionBody = z.output<typeof questionBodySchema>;

export const importBodySchema = z.strictObject({
  content: z.string().max(importContentMaxLength),
});

export const importCleanBodySchema = z.strictObject({
  content: z.string().max(aiCleanContentMaxLength),
});

export const importConfirmBodySchema = importBodySchema.extend({
  includeDuplicates: z.boolean().optional(),
});
