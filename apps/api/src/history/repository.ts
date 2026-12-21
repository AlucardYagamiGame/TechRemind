import { and, desc, eq, inArray, lt } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { collections, topics, trainingSessions } from '../db/schema.ts';
import type { SaveHistoryInput } from './schemas.ts';

type Counts = Omit<SaveHistoryInput, 'topicSlugs' | 'collectionIds'>;

export interface NewHistoryRecord extends Counts {
  userId: string;
  topicIds: string[];
  collectionIds: string[];
  finishedAt: Date;
}

export interface HistoryRecord extends NewHistoryRecord {
  id: string;
}

export interface TopicRecord {
  id: string;
  slug: string;
  nameUk: string;
  nameEn: string;
}

export interface CollectionRecord {
  id: string;
  title: string;
}

const topicColumns = {
  id: topics.id,
  slug: topics.slug,
  nameUk: topics.nameUk,
  nameEn: topics.nameEn,
};

export interface HistoryRepository {
  findTopicsBySlugs(slugs: string[]): Promise<TopicRecord[]>;
  findTopicsByIds(ids: string[]): Promise<TopicRecord[]>;
  findCollections(userId: string, ids: string[]): Promise<CollectionRecord[]>;
  insert(record: NewHistoryRecord): Promise<void>;
  list(userId: string): Promise<HistoryRecord[]>;
  deleteOlderThan(userId: string, date: Date): Promise<void>;
  deleteAll(userId: string): Promise<void>;
  deleteOne(userId: string, id: string): Promise<boolean>;
}

export function createHistoryRepository(db: Db): HistoryRepository {
  return {
    async findTopicsBySlugs(slugs) {
      return db
        .select(topicColumns)
        .from(topics)
        .where(inArray(topics.slug, slugs));
    },

    async findTopicsByIds(ids) {
      return db
        .select(topicColumns)
        .from(topics)
        .where(inArray(topics.id, ids));
    },

    async findCollections(userId, ids) {
      return db
        .select({ id: collections.id, title: collections.title })
        .from(collections)
        .where(
          and(eq(collections.ownerId, userId), inArray(collections.id, ids)),
        );
    },

    async insert(record) {
      await db.insert(trainingSessions).values(record);
    },

    async list(userId) {
      const rows = await db
        .select()
        .from(trainingSessions)
        .where(eq(trainingSessions.userId, userId))
        .orderBy(desc(trainingSessions.finishedAt));
      return rows as HistoryRecord[];
    },

    async deleteOlderThan(userId, date) {
      await db
        .delete(trainingSessions)
        .where(
          and(
            eq(trainingSessions.userId, userId),
            lt(trainingSessions.finishedAt, date),
          ),
        );
    },

    async deleteAll(userId) {
      await db
        .delete(trainingSessions)
        .where(eq(trainingSessions.userId, userId));
    },

    async deleteOne(userId, id) {
      const rows = await db
        .delete(trainingSessions)
        .where(
          and(eq(trainingSessions.userId, userId), eq(trainingSessions.id, id)),
        )
        .returning({ id: trainingSessions.id });
      return rows.length > 0;
    },
  };
}
