import { and, count, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import {
  collections,
  questionProgress,
  questions,
  quizOptions,
  topics,
} from '../db/schema.ts';
import type { SavedStatus } from '../domain/decay.ts';

export interface SessionTopicRow {
  id: string;
  slug: string;
  quizEnabled: boolean;
}

export interface SessionQuestionRow {
  id: string;
  slug: string | null;
  topicSlug: string | null;
  collectionId: string | null;
  promptUk: string;
  promptEn: string;
  answerUk: string;
  answerEn: string;
  explanationUk: string | null;
  explanationEn: string | null;
}

export interface QuestionProgressRow {
  questionId: string;
  status: SavedStatus;
  statusUpdatedAt: Date;
}

export interface QuizOptionRow {
  questionId: string;
  textUk: string;
  textEn: string;
  isCorrect: boolean;
}

export interface SessionsRepository {
  findTopics(slugs: string[]): Promise<SessionTopicRow[]>;
  listQuestions(topicIds: string[]): Promise<SessionQuestionRow[]>;
  listProgress(
    userId: string,
    questionIds: string[],
  ): Promise<QuestionProgressRow[]>;
  countOwnedCollections(ownerId: string, ids: string[]): Promise<number>;
  listCollectionQuestions(
    ownerId: string,
    collectionIds: string[],
  ): Promise<SessionQuestionRow[]>;
  listAllQuestions(): Promise<SessionQuestionRow[]>;
  listAllProgress(userId: string): Promise<QuestionProgressRow[]>;
  listQuizOptions(questionIds: string[]): Promise<QuizOptionRow[]>;
}

const questionColumns = {
  id: questions.id,
  slug: questions.slug,
  topicSlug: topics.slug,
  promptUk: questions.promptUk,
  promptEn: questions.promptEn,
  answerUk: questions.answerUk,
  answerEn: questions.answerEn,
  explanationUk: questions.explanationUk,
  explanationEn: questions.explanationEn,
  collectionId: questions.collectionId,
};

function cacheOnce<T>(load: () => Promise<T>): () => Promise<T> {
  let cached: Promise<T> | undefined;
  return () => {
    cached ??= load().catch((error: unknown) => {
      cached = undefined;
      throw error;
    });
    return cached;
  };
}

const isPublicAndActive = and(
  eq(questions.visibility, 'public'),
  isNull(questions.retiredAt),
);

export function createSessionsRepository(db: Db): SessionsRepository {
  const selectProgress = async (where: SQL | undefined) => {
    const rows = await db
      .select({
        questionId: questionProgress.questionId,
        status: questionProgress.status,
        statusUpdatedAt: questionProgress.statusUpdatedAt,
      })
      .from(questionProgress)
      .where(where);
    return rows.map((row) => ({ ...row, status: row.status as SavedStatus }));
  };

  const activeTopics = cacheOnce(() =>
    db
      .select({
        id: topics.id,
        slug: topics.slug,
        quizEnabled: topics.quizEnabled,
      })
      .from(topics)
      .where(isNull(topics.retiredAt)),
  );

  const publicQuestions = cacheOnce(() =>
    db
      .select({ ...questionColumns, topicId: questions.topicId })
      .from(questions)
      .innerJoin(topics, eq(questions.topicId, topics.id))
      .where(and(isPublicAndActive, isNull(topics.retiredAt))),
  );

  const publicQuizOptions = cacheOnce(() =>
    db
      .select({
        questionId: quizOptions.questionId,
        textUk: quizOptions.textUk,
        textEn: quizOptions.textEn,
        isCorrect: quizOptions.isCorrect,
      })
      .from(quizOptions)
      .innerJoin(questions, eq(questions.id, quizOptions.questionId))
      .where(isPublicAndActive),
  );

  return {
    async findTopics(slugs) {
      const wanted = new Set(slugs);
      return (await activeTopics()).filter((topic) => wanted.has(topic.slug));
    },

    async listQuestions(topicIds) {
      const wanted = new Set(topicIds);
      return (await publicQuestions()).filter(
        (question) => question.topicId !== null && wanted.has(question.topicId),
      );
    },

    async countOwnedCollections(ownerId, ids) {
      const [row] = await db
        .select({ total: count() })
        .from(collections)
        .where(
          and(eq(collections.ownerId, ownerId), inArray(collections.id, ids)),
        );
      return row?.total ?? 0;
    },

    async listCollectionQuestions(ownerId, collectionIds) {
      return db
        .select(questionColumns)
        .from(questions)
        .leftJoin(topics, eq(questions.topicId, topics.id))
        .where(
          and(
            eq(questions.ownerId, ownerId),
            inArray(questions.collectionId, collectionIds),
            eq(questions.visibility, 'private'),
          ),
        );
    },

    async listAllQuestions() {
      return [...(await publicQuestions())];
    },

    async listProgress(userId, questionIds) {
      return selectProgress(
        and(
          eq(questionProgress.userId, userId),
          inArray(questionProgress.questionId, questionIds),
        ),
      );
    },

    async listAllProgress(userId) {
      return selectProgress(eq(questionProgress.userId, userId));
    },

    async listQuizOptions(questionIds) {
      const wanted = new Set(questionIds);
      return (await publicQuizOptions()).filter((option) =>
        wanted.has(option.questionId),
      );
    },
  };
}
