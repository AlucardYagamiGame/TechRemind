import { and, asc, count, eq, isNull } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { questions, topics } from '../db/schema.ts';

export interface TopicRow {
  slug: string;
  nameUk: string;
  nameEn: string;
  descriptionUk: string;
  descriptionEn: string;
  quizEnabled: boolean;
  questionCount: number;
}

export interface TopicsRepository {
  listTopics(): Promise<TopicRow[]>;
}

export function createTopicsRepository(db: Db): TopicsRepository {
  return {
    async listTopics() {
      return db
        .select({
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
          and(eq(questions.topicId, topics.id), eq(questions.visibility, 'public'), isNull(questions.retiredAt)),
        )
        .where(isNull(topics.retiredAt))
        .groupBy(topics.id)
        .orderBy(asc(topics.sortOrder));
    },
  };
}
