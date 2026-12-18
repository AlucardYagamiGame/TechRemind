import { getCollectionLimits } from '../config/collection-limits.ts';
import { createDuplicateIndex } from '../domain/duplicate.ts';
import { AppError } from '../http/errors.ts';
import type {
  QuestionContent,
  QuestionRow,
  QuestionsRepository,
} from './question-repository.ts';
import type { CollectionsRepository } from './repository.ts';
import type { QuestionBody } from './schemas.ts';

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
  create(
    ownerId: string,
    role: string,
    collectionId: string,
    input: QuestionBody,
  ): Promise<QuestionDto>;
  update(
    ownerId: string,
    collectionId: string,
    questionId: string,
    input: QuestionBody,
  ): Promise<QuestionDto>;
  remove(
    ownerId: string,
    collectionId: string,
    questionId: string,
  ): Promise<void>;
}

export interface QuestionsServiceOptions {
  collections: Pick<CollectionsRepository, 'findByOwner'>;
  questions: QuestionsRepository;
}

function toDto(row: QuestionRow): QuestionDto {
  return {
    id: row.id,
    prompt: { uk: row.promptUk, en: row.promptEn },
    answer: { uk: row.answerUk, en: row.answerEn },
    explanation: { uk: row.explanationUk ?? '', en: row.explanationEn ?? '' },
  };
}

function toContent(input: QuestionBody): QuestionContent {
  return {
    promptUk: input.prompt.uk,
    promptEn: input.prompt.en,
    answerUk: input.answer.uk,
    answerEn: input.answer.en,
    explanationUk: input.explanation?.uk || null,
    explanationEn: input.explanation?.en || null,
  };
}

const notFound = () => new AppError('not_found', 'Question not found');

export function createQuestionsService({
  collections,
  questions,
}: QuestionsServiceOptions): QuestionsService {
  const requireCollection = async (ownerId: string, collectionId: string) => {
    if (!(await collections.findByOwner(ownerId, collectionId)))
      throw new AppError('not_found', 'Collection not found');
  };

  const rejectDuplicate = async (
    ownerId: string,
    input: QuestionBody,
    ownQuestionId?: string,
  ) => {
    const rows = (await questions.listPromptsByOwner(ownerId)).filter(
      (row) => row.id !== ownQuestionId,
    );
    const ukIndex = createDuplicateIndex(
      rows.map((row) => ({ id: row.id, prompt: row.promptUk })),
    );
    const enIndex = createDuplicateIndex(
      rows.map((row) => ({ id: row.id, prompt: row.promptEn })),
    );
    const questionId =
      ukIndex.find(input.prompt.uk) ?? enIndex.find(input.prompt.en);
    if (questionId)
      throw new AppError(
        'duplicate_question',
        'You already have this question',
        {
          questionId,
        },
      );
  };

  return {
    async list(ownerId, collectionId) {
      await requireCollection(ownerId, collectionId);
      const rows = await questions.listInCollection(ownerId, collectionId);
      return rows.map(toDto);
    },

    async create(ownerId, role, collectionId, input) {
      await requireCollection(ownerId, collectionId);
      await rejectDuplicate(ownerId, input);
      const result = await questions.insertMany(
        ownerId,
        collectionId,
        [toContent(input)],
        getCollectionLimits(role).questionsPerCollection,
      );
      if (result.status === 'not_found')
        throw new AppError('not_found', 'Collection not found');
      if (result.status === 'limit_reached')
        throw new AppError('limit_reached', 'Question limit reached');
      return toDto(result.questions[0]!);
    },

    async update(ownerId, collectionId, questionId, input) {
      const current = await questions.findInCollection(
        ownerId,
        collectionId,
        questionId,
      );
      if (!current) throw notFound();
      await rejectDuplicate(ownerId, input, questionId);
      const row = await questions.update(
        ownerId,
        collectionId,
        questionId,
        toContent(input),
      );
      if (!row) throw notFound();
      return toDto(row);
    },

    async remove(ownerId, collectionId, questionId) {
      if (!(await questions.delete(ownerId, collectionId, questionId)))
        throw notFound();
    },
  };
}
