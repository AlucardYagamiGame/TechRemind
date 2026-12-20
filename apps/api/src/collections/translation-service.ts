import {
  collectionFieldMaxLength,
  translateMaxCharacters,
} from '../config/collection-limits.ts';
import { normalizeText } from '../domain/duplicate.ts';
import { protectText, restoreText } from '../domain/translation-text.ts';
import { AppError } from '../http/errors.ts';
import type {
  QuestionRow,
  QuestionsRepository,
  TranslationFill,
} from './question-repository.ts';
import type { CollectionsRepository } from './repository.ts';
import type { TranslationLanguage, Translator } from './translator.ts';

export interface TranslateResult {
  translated: number;
  skipped: number;
  duplicates: { prompt: string; language: TranslationLanguage }[];
}

export interface TranslationService {
  translate(ownerId: string, collectionId: string): Promise<TranslateResult>;
}

export interface TranslationServiceOptions {
  collections: Pick<CollectionsRepository, 'findByOwner'>;
  questions: Pick<
    QuestionsRepository,
    'listInCollection' | 'listPromptsByOwner' | 'fillTranslations'
  >;
  translator?: Translator | undefined;
}

type Field = 'prompt' | 'answer' | 'explanation';

interface Job {
  questionId: string;
  from: TranslationLanguage;
  to: TranslationLanguage;
  texts: Partial<Record<Field, string>>;
}

const other = (language: TranslationLanguage): TranslationLanguage =>
  language === 'uk' ? 'en' : 'uk';

function side(row: QuestionRow, language: TranslationLanguage) {
  return language === 'uk'
    ? {
        prompt: row.promptUk,
        answer: row.answerUk,
        explanation: row.explanationUk ?? '',
      }
    : {
        prompt: row.promptEn,
        answer: row.answerEn,
        explanation: row.explanationEn ?? '',
      };
}

function jobFor(row: QuestionRow): Job | null {
  for (const from of ['en', 'uk'] as const) {
    const source = side(row, from);
    const target = side(row, other(from));
    if (source.prompt === '') continue;
    if (target.prompt === '')
      return {
        questionId: row.id,
        from,
        to: other(from),
        texts: {
          prompt: source.prompt,
          answer: source.answer,
          ...(source.explanation ? { explanation: source.explanation } : {}),
        },
      };
    if (source.explanation !== '' && target.explanation === '')
      return {
        questionId: row.id,
        from,
        to: other(from),
        texts: { explanation: source.explanation },
      };
  }
  return null;
}

export function createTranslationService({
  collections,
  questions,
  translator,
}: TranslationServiceOptions): TranslationService {
  async function translateJobs(jobs: Job[]): Promise<TranslationFill[]> {
    const fills: TranslationFill[] = [];
    for (const from of ['en', 'uk'] as const) {
      const group = jobs.filter((job) => job.from === from);
      const parts = group.flatMap((job) =>
        Object.entries(job.texts).map(([field, text]) => ({
          job,
          field: field as Field,
          ...protectText(text),
        })),
      );
      if (parts.length === 0) continue;
      const translated = await translator!.translate(
        parts.map((part) => part.markup),
        from,
        other(from),
      );
      const byJob = new Map<Job, Partial<Record<Field, string | null>>>();
      parts.forEach((part, index) => {
        const text = restoreText(translated[index] ?? '', part.kept);
        const fields = byJob.get(part.job) ?? {};
        fields[part.field] =
          text === null || text === '' || text.length > collectionFieldMaxLength
            ? null
            : text;
        byJob.set(part.job, fields);
      });
      for (const [job, fields] of byJob) {
        if (Object.values(fields).includes(null)) continue;
        fills.push({
          questionId: job.questionId,
          language: job.to,
          ...(fields as Partial<Record<Field, string>>),
        });
      }
    }
    return fills;
  }

  async function findDuplicates(ownerId: string, fills: TranslationFill[]) {
    const rows = await questions.listPromptsByOwner(ownerId);
    const duplicates: TranslateResult['duplicates'] = [];
    for (const fill of fills) {
      if (fill.prompt === undefined) continue;
      const key = normalizeText(fill.prompt);
      const same = rows.filter(
        (row) =>
          row.id !== fill.questionId &&
          normalizeText(
            fill.language === 'uk' ? row.promptUk : row.promptEn,
          ) === key,
      );
      if (key !== '' && same.length > 0)
        duplicates.push({ prompt: fill.prompt, language: fill.language });
    }
    return duplicates;
  }

  return {
    async translate(ownerId, collectionId) {
      if (!(await collections.findByOwner(ownerId, collectionId)))
        throw new AppError('not_found', 'Collection not found');
      const jobs = (await questions.listInCollection(ownerId, collectionId))
        .map(jobFor)
        .filter((job): job is Job => job !== null);
      if (jobs.length === 0)
        return { translated: 0, skipped: 0, duplicates: [] };
      if (!translator)
        throw new AppError(
          'translation_unavailable',
          'Translation is not available right now',
        );
      const characters = jobs
        .flatMap((job) => Object.values(job.texts))
        .reduce((total, text) => total + text.length, 0);
      if (characters > translateMaxCharacters)
        throw new AppError(
          'limit_reached',
          'Too much text to translate at once',
        );

      const fills = await translateJobs(jobs);
      const translated = await questions.fillTranslations(
        ownerId,
        collectionId,
        fills,
      );
      return {
        translated,
        skipped: jobs.length - fills.length,
        duplicates: await findDuplicates(ownerId, fills),
      };
    },
  };
}
