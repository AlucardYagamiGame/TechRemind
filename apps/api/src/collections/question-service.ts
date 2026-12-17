import { AppError } from '../http/errors.ts';
import type {
  QuestionRow,
  QuestionsRepository,
} from './question-repository.ts';
import type { CollectionsRepository } from './repository.ts';

export interface Localized {
  uk: string;
  en: string;
}

export interface QuestionDto {
  id: string;
  prompt: Localized;
  answer: Localized;
  explanation: Localized;
}

export interface QuestionsService {
  list(ownerId: string, collectionId: string): Promise<QuestionDto[]>;
}

export interface QuestionsServiceOptions {
  collections: Pick<CollectionsRepository, 'findByOwner'>;
  questions: Pick<QuestionsRepository, 'listInCollection'>;
}

function toDto(row: QuestionRow): QuestionDto {
  return {
    id: row.id,
    prompt: { uk: row.promptUk, en: row.promptEn },
    answer: { uk: row.answerUk, en: row.answerEn },
    explanation: { uk: row.explanationUk ?? '', en: row.explanationEn ?? '' },
  };
}

export function createQuestionsService({
  collections,
  questions,
}: QuestionsServiceOptions): QuestionsService {
  return {
    async list(ownerId, collectionId) {
      if (!(await collections.findByOwner(ownerId, collectionId)))
        throw new AppError('not_found', 'Collection not found');
      const rows = await questions.listInCollection(ownerId, collectionId);
      return rows.map(toDto);
    },
  };
}
