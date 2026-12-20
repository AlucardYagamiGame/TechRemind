import {
  collectionFieldMaxLength,
  getCollectionLimits,
} from '../config/collection-limits.ts';
import {
  looksLikeQuestions,
  parseCollectionText,
  type CollectionLanguage,
  type ParseError,
} from '../domain/collection-text.ts';
import { createDuplicateIndex } from '../domain/duplicate.ts';
import { AppError } from '../http/errors.ts';
import type { ImportCleaner, ImportCleanResult } from './import-cleaner.ts';
import type {
  QuestionContent,
  QuestionsRepository,
} from './question-repository.ts';
import type { CollectionsRepository } from './repository.ts';

export type ImportVerdict = 'ok' | 'exact' | 'repeated_in_file';

export interface ImportItem {
  line: number;
  prompt: string;
  answer: string;
  explanation: string;
  verdict: ImportVerdict;
}

export interface ImportPreview {
  language: CollectionLanguage | null;
  items: ImportItem[];
  errors: ParseError[];
}

export interface ImportResult {
  added: number;
  skipped: { line: number; reason: Exclude<ImportVerdict, 'ok'> }[];
}

export interface ImportService {
  preview(
    ownerId: string,
    role: string,
    collectionId: string,
    content: string,
  ): Promise<ImportPreview>;
  confirm(
    ownerId: string,
    role: string,
    collectionId: string,
    content: string,
    includeDuplicates?: boolean,
  ): Promise<ImportResult>;
  clean(
    ownerId: string,
    collectionId: string,
    content: string,
  ): Promise<ImportCleanResult>;
}

export interface ImportServiceOptions {
  collections: Pick<CollectionsRepository, 'findByOwner'>;
  questions: Pick<
    QuestionsRepository,
    'listInCollection' | 'listPromptsByOwner' | 'insertMany'
  >;
  cleaner?: ImportCleaner | undefined;
}

function toContent(
  item: ImportItem,
  language: CollectionLanguage,
): QuestionContent {
  const isUk = language === 'uk';
  const explanation = item.explanation || null;
  return {
    promptUk: isUk ? item.prompt : '',
    promptEn: isUk ? '' : item.prompt,
    answerUk: isUk ? item.answer : '',
    answerEn: isUk ? '' : item.answer,
    explanationUk: isUk ? explanation : null,
    explanationEn: isUk ? null : explanation,
  };
}

export function createImportService({
  collections,
  questions,
  cleaner,
}: ImportServiceOptions): ImportService {
  const analyse = async (
    ownerId: string,
    role: string,
    collectionId: string,
    content: string,
  ) => {
    if (!(await collections.findByOwner(ownerId, collectionId)))
      throw new AppError('not_found', 'Collection not found');
    const limits = getCollectionLimits(role);
    const parsed = parseCollectionText(content, {
      maxFieldLength: collectionFieldMaxLength,
    });
    if (parsed.items.length > limits.itemsPerImport)
      throw new AppError('limit_reached', 'Import limit reached');

    const language = parsed.language;
    const existing = createDuplicateIndex();
    if (language)
      for (const row of await questions.listPromptsByOwner(ownerId))
        existing.add({
          id: row.id,
          prompt: language === 'uk' ? row.promptUk : row.promptEn,
        });

    const seenInFile = createDuplicateIndex();
    const items = parsed.items.map((item): ImportItem => {
      if (existing.find(item.prompt)) return { ...item, verdict: 'exact' };
      if (seenInFile.find(item.prompt))
        return { ...item, verdict: 'repeated_in_file' };
      seenInFile.add({ id: String(item.line), prompt: item.prompt });
      return { ...item, verdict: 'ok' };
    });

    const currentCount = (
      await questions.listInCollection(ownerId, collectionId)
    ).length;
    const addable = items.filter((item) => item.verdict === 'ok').length;
    if (currentCount + addable > limits.questionsPerCollection)
      throw new AppError('limit_reached', 'Question limit reached');

    return {
      language,
      items,
      errors: parsed.errors,
      limits,
      currentCount,
    };
  };

  return {
    async preview(ownerId, role, collectionId, content) {
      const { language, items, errors } = await analyse(
        ownerId,
        role,
        collectionId,
        content,
      );
      return { language, items, errors };
    },

    async confirm(
      ownerId,
      role,
      collectionId,
      content,
      includeDuplicates = false,
    ) {
      const { language, items, errors, limits, currentCount } = await analyse(
        ownerId,
        role,
        collectionId,
        content,
      );
      if (language === null || errors.length > 0)
        throw new AppError('validation_error', 'The file has errors');

      const addable = includeDuplicates
        ? items
        : items.filter((item) => item.verdict === 'ok');
      if (currentCount + addable.length > limits.questionsPerCollection)
        throw new AppError('limit_reached', 'Question limit reached');
      const result = await questions.insertMany(
        ownerId,
        collectionId,
        addable.map((item) => toContent(item, language)),
        limits.questionsPerCollection,
      );
      if (result.status === 'not_found')
        throw new AppError('not_found', 'Collection not found');
      if (result.status === 'limit_reached')
        throw new AppError('limit_reached', 'Question limit reached');

      return {
        added: addable.length,
        skipped: items.flatMap((item) =>
          item.verdict === 'ok' || includeDuplicates
            ? []
            : [{ line: item.line, reason: item.verdict }],
        ),
      };
    },

    async clean(ownerId, collectionId, content) {
      if (!(await collections.findByOwner(ownerId, collectionId)))
        throw new AppError('not_found', 'Collection not found');
      if (!looksLikeQuestions(content))
        throw new AppError(
          'validation_error',
          'The text does not look like questions',
        );
      if (!cleaner)
        throw new AppError('ai_unavailable', 'AI is not available right now');
      return cleaner.clean(content);
    },
  };
}
