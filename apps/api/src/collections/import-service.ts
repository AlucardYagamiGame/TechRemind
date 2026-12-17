import {
  collectionFieldMaxLength,
  getCollectionLimits,
} from '../config/collection-limits.ts';
import {
  parseCollectionText,
  type CollectionLanguage,
  type ParseError,
} from '../domain/collection-text.ts';
import { createDuplicateIndex } from '../domain/duplicate.ts';
import { AppError } from '../http/errors.ts';
import type { QuestionsRepository } from './question-repository.ts';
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

export interface ImportService {
  preview(
    ownerId: string,
    role: string,
    collectionId: string,
    content: string,
  ): Promise<ImportPreview>;
}

export interface ImportServiceOptions {
  collections: Pick<CollectionsRepository, 'findByOwner'>;
  questions: Pick<
    QuestionsRepository,
    'listInCollection' | 'listPromptsByOwner'
  >;
}

export function createImportService({
  collections,
  questions,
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

    return { language, items, errors: parsed.errors };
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
  };
}
