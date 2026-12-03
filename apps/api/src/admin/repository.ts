import {
  and,
  asc,
  count,
  countDistinct,
  desc,
  eq,
  isNotNull,
  isNull,
  ne,
} from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { questionProgress, questions, topics, users } from '../db/schema.ts';

export interface TopicPopularityRow {
  slug: string;
  nameUk: string;
  nameEn: string;
  userCount: number;
}

export interface AdminRepository {
  countUsers(excludedEmail: string | undefined): Promise<number>;
  listTopicPopularity(
    excludedEmail: string | undefined,
  ): Promise<TopicPopularityRow[]>;
}

const countedUsers = (excludedEmail: string | undefined) =>
  and(
    eq(users.role, 'user'),
    isNotNull(users.emailVerifiedAt),
    excludedEmail ? ne(users.email, excludedEmail) : undefined,
  );

export function createAdminRepository(db: Db): AdminRepository {
  return {
    async countUsers(excludedEmail) {
      const [row] = await db
        .select({ total: count() })
        .from(users)
        .where(countedUsers(excludedEmail));
      return row?.total ?? 0;
    },

    async listTopicPopularity(excludedEmail) {
      const userCount = countDistinct(users.id);
      return db
        .select({
          slug: topics.slug,
          nameUk: topics.nameUk,
          nameEn: topics.nameEn,
          userCount,
        })
        .from(topics)
        .leftJoin(
          questions,
          and(
            eq(questions.topicId, topics.id),
            eq(questions.visibility, 'public'),
            isNull(questions.retiredAt),
          ),
        )
        .leftJoin(
          questionProgress,
          eq(questionProgress.questionId, questions.id),
        )
        .leftJoin(
          users,
          and(
            eq(users.id, questionProgress.userId),
            countedUsers(excludedEmail),
          ),
        )
        .where(isNull(topics.retiredAt))
        .groupBy(topics.id)
        .orderBy(desc(userCount), asc(topics.sortOrder));
    },
  };
}
