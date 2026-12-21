import { and, asc, count, eq, isNull } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { questionProgress, questions, topics } from '../db/schema.ts';
import type { SavedStatus } from '../domain/decay.ts';

export interface TopicRow {
  id: string;
  slug: string;
  nameUk: string;
  nameEn: string;
  descriptionUk: string;
  descriptionEn: string;
  quizEnabled: boolean;
  questionCount: number;
}

export interface ProgressRow {
  topicId: string | null;
  status: SavedStatus;
  statusUpdatedAt: Date;
}

export interface TopicsRepository {
  listTopics(): Promise<TopicRow[]>;
  listProgress(userId: string): Promise<ProgressRow[]>;
}

const isPublicAndActive = and(
  eq(questions.visibility, 'public'),
  isNull(questions.retiredAt),
);

export function createTopicsRepository(db: Db): TopicsRepository {
  let cachedTopics: Promise<TopicRow[]> | undefined;

  const loadTopics = () =>
    db
      .select({
        id: topics.id,
        slug: topics.slug,
        nameUk: topics.nameUk,
        nameEn: topics.nameEn,
        descriptionUk: topics.descriptionUk,
        descriptionEn: topics.descriptionEn,
        quizEnabled: topics.quizEnabled,
        questionCount: count(questions.id),
      })
      .from(topics)
      .leftJoin(
        questions,
        and(eq(questions.topicId, topics.id), isPublicAndActive),
      )
      .where(isNull(topics.retiredAt))
      .groupBy(topics.id)
      .orderBy(asc(topics.sortOrder));

  return {
    listTopics() {
      cachedTopics ??= loadTopics().catch((error: unknown) => {
        cachedTopics = undefined;
        throw error;
      });
      return cachedTopics;
    },

    async listProgress(userId) {
      const rows = await db
        .select({
          topicId: questions.topicId,
          status: questionProgress.status,
          statusUpdatedAt: questionProgress.statusUpdatedAt,
        })
        .from(questionProgress)
        .innerJoin(questions, eq(questions.id, questionProgress.questionId))
        .where(and(eq(questionProgress.userId, userId), isPublicAndActive));
      return rows.map((row) => ({ ...row, status: row.status as SavedStatus }));
    },
  };
}
