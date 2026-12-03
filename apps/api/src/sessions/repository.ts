import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import {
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
  topicSlug: string;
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
  listQuizOptions(questionIds: string[]): Promise<QuizOptionRow[]>;
}

export function createSessionsRepository(db: Db): SessionsRepository {
  return {
    async findTopics(slugs) {
      return db
        .select({
          id: topics.id,
          slug: topics.slug,
          quizEnabled: topics.quizEnabled,
        })
        .from(topics)
        .where(and(inArray(topics.slug, slugs), isNull(topics.retiredAt)));
    },

    async listQuestions(topicIds) {
      return db
        .select({
          id: questions.id,
          slug: questions.slug,
          topicSlug: topics.slug,
          promptUk: questions.promptUk,
          promptEn: questions.promptEn,
          answerUk: questions.answerUk,
          answerEn: questions.answerEn,
          explanationUk: questions.explanationUk,
          explanationEn: questions.explanationEn,
        })
        .from(questions)
        .innerJoin(topics, eq(questions.topicId, topics.id))
        .where(
          and(
            inArray(questions.topicId, topicIds),
            eq(questions.visibility, 'public'),
            isNull(questions.retiredAt),
          ),
        );
    },

    async listProgress(userId, questionIds) {
      const rows = await db
        .select({
          questionId: questionProgress.questionId,
          status: questionProgress.status,
          statusUpdatedAt: questionProgress.statusUpdatedAt,
        })
        .from(questionProgress)
        .where(
          and(
            eq(questionProgress.userId, userId),
            inArray(questionProgress.questionId, questionIds),
          ),
        );
      return rows.map((row) => ({ ...row, status: row.status as SavedStatus }));
    },

    async listQuizOptions(questionIds) {
      return db
        .select({
          questionId: quizOptions.questionId,
          textUk: quizOptions.textUk,
          textEn: quizOptions.textEn,
          isCorrect: quizOptions.isCorrect,
        })
        .from(quizOptions)
        .where(inArray(quizOptions.questionId, questionIds));
    },
  };
}
