import { and, asc, count, eq, gte, isNull, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import {
  activityDays,
  questionProgress,
  questions,
  topics,
} from '../db/schema.ts';
import type { SavedStatus } from '../domain/decay.ts';

export interface ProgressRecord {
  userId: string;
  questionId: string;
  status: SavedStatus;
  statusUpdatedAt: Date;
}

export interface ActivityDayRow {
  day: string;
  answerCount: number;
}

export interface ActivityTopicRow {
  id: string;
  slug: string;
  nameUk: string;
  nameEn: string;
  questionCount: number;
}

export interface ActivityProgressRow {
  topicId: string | null;
  status: SavedStatus;
  statusUpdatedAt: Date;
}

export interface ProgressRepository {
  canSaveProgress(userId: string, questionId: string): Promise<boolean>;
  saveStatus(record: ProgressRecord): Promise<void>;
  listActivityDays(userId: string, since: string): Promise<ActivityDayRow[]>;
  listActivityTopics(): Promise<ActivityTopicRow[]>;
  listActivityProgress(userId: string): Promise<ActivityProgressRow[]>;
}

const isPublicAndActive = and(
  eq(questions.visibility, 'public'),
  isNull(questions.retiredAt),
);

export function createProgressRepository(db: Db): ProgressRepository {
  return {
    async canSaveProgress(userId, questionId) {
      const rows = await db
        .select({ id: questions.id })
        .from(questions)
        .where(
          and(
            eq(questions.id, questionId),
            or(
              and(
                eq(questions.visibility, 'public'),
                isNull(questions.retiredAt),
              ),
              and(
                eq(questions.visibility, 'private'),
                eq(questions.ownerId, userId),
              ),
            ),
          ),
        )
        .limit(1);
      return rows.length > 0;
    },

    async saveStatus(record) {
      await db
        .insert(questionProgress)
        .values(record)
        .onConflictDoUpdate({
          target: [questionProgress.userId, questionProgress.questionId],
          set: {
            status: record.status,
            statusUpdatedAt: record.statusUpdatedAt,
          },
        });
      await db
        .insert(activityDays)
        .values({
          userId: record.userId,
          day: record.statusUpdatedAt.toISOString().slice(0, 10),
          answerCount: 1,
        })
        .onConflictDoUpdate({
          target: [activityDays.userId, activityDays.day],
          set: { answerCount: sql`${activityDays.answerCount} + 1` },
        });
    },

    async listActivityDays(userId, since) {
      return db
        .select({
          day: activityDays.day,
          answerCount: activityDays.answerCount,
        })
        .from(activityDays)
        .where(
          and(eq(activityDays.userId, userId), gte(activityDays.day, since)),
        )
        .orderBy(asc(activityDays.day));
    },

    async listActivityTopics() {
      return db
        .select({
          id: topics.id,
          slug: topics.slug,
          nameUk: topics.nameUk,
          nameEn: topics.nameEn,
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
    },

    async listActivityProgress(userId) {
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
