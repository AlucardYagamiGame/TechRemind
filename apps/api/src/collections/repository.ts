import { and, asc, count, eq, isNotNull, sql } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import {
  collections,
  questionProgress,
  questions,
  users,
} from '../db/schema.ts';
import type { SavedStatus } from '../domain/decay.ts';

export interface CollectionRow {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectionSummaryRow extends CollectionRow {
  questionCount: number;
  ukCount: number;
  enCount: number;
}

export interface CollectionProgressRow {
  collectionId: string | null;
  status: SavedStatus;
  statusUpdatedAt: Date;
}

export type CreateCollectionResult =
  | { status: 'ok'; collection: CollectionRow }
  | { status: 'limit_reached' }
  | { status: 'title_taken' };

export type RenameCollectionResult =
  | { status: 'ok'; collection: CollectionRow }
  | { status: 'not_found' }
  | { status: 'title_taken' };

export interface CollectionsRepository {
  listByOwner(ownerId: string): Promise<CollectionSummaryRow[]>;
  listProgress(ownerId: string): Promise<CollectionProgressRow[]>;
  findByOwner(ownerId: string, id: string): Promise<CollectionRow | null>;
  countByOwner(ownerId: string): Promise<number>;
  create(
    ownerId: string,
    title: string,
    maxCollections: number,
  ): Promise<CreateCollectionResult>;
  rename(
    ownerId: string,
    id: string,
    title: string,
  ): Promise<RenameCollectionResult>;
  delete(ownerId: string, id: string): Promise<boolean>;
}

const TITLE_UNIQUE_CONSTRAINT = 'collections_owner_id_lower_title_unique';
const UNIQUE_VIOLATION = '23505';
const MAX_CAUSE_DEPTH = 3;

const collectionColumns = {
  id: collections.id,
  title: collections.title,
  createdAt: collections.createdAt,
  updatedAt: collections.updatedAt,
};

function isTitleTaken(error: unknown): boolean {
  let current: unknown = error;
  for (let depth = 0; depth < MAX_CAUSE_DEPTH; depth += 1) {
    if (typeof current !== 'object' || current === null) return false;
    const { code, constraint, cause } = current as {
      code?: unknown;
      constraint?: unknown;
      cause?: unknown;
    };
    if (code === UNIQUE_VIOLATION && constraint === TITLE_UNIQUE_CONSTRAINT)
      return true;
    current = cause;
  }
  return false;
}

export function createCollectionsRepository(db: Db): CollectionsRepository {
  return {
    async listByOwner(ownerId) {
      return db
        .select({
          ...collectionColumns,
          questionCount: count(questions.id),
          ukCount:
            sql<number>`count(${questions.id}) filter (where ${questions.promptUk} <> '')`.mapWith(
              Number,
            ),
          enCount:
            sql<number>`count(${questions.id}) filter (where ${questions.promptEn} <> '')`.mapWith(
              Number,
            ),
        })
        .from(collections)
        .leftJoin(
          questions,
          and(
            eq(questions.collectionId, collections.id),
            eq(questions.ownerId, ownerId),
          ),
        )
        .where(eq(collections.ownerId, ownerId))
        .groupBy(collections.id)
        .orderBy(asc(collections.createdAt), asc(collections.id));
    },

    async listProgress(ownerId) {
      const rows = await db
        .select({
          collectionId: questions.collectionId,
          status: questionProgress.status,
          statusUpdatedAt: questionProgress.statusUpdatedAt,
        })
        .from(questionProgress)
        .innerJoin(questions, eq(questions.id, questionProgress.questionId))
        .where(
          and(
            eq(questionProgress.userId, ownerId),
            eq(questions.ownerId, ownerId),
            isNotNull(questions.collectionId),
          ),
        );
      return rows.map((row) => ({ ...row, status: row.status as SavedStatus }));
    },

    async findByOwner(ownerId, id) {
      const [row] = await db
        .select(collectionColumns)
        .from(collections)
        .where(and(eq(collections.id, id), eq(collections.ownerId, ownerId)));
      return row ?? null;
    },

    async countByOwner(ownerId) {
      const [row] = await db
        .select({ total: count() })
        .from(collections)
        .where(eq(collections.ownerId, ownerId));
      return row?.total ?? 0;
    },

    async create(ownerId, title, maxCollections) {
      try {
        return await db.transaction(async (tx) => {
          await tx
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, ownerId))
            .for('update');
          const [counted] = await tx
            .select({ total: count() })
            .from(collections)
            .where(eq(collections.ownerId, ownerId));
          if ((counted?.total ?? 0) >= maxCollections)
            return { status: 'limit_reached' } as const;
          const [row] = await tx
            .insert(collections)
            .values({ ownerId, title })
            .returning(collectionColumns);
          return { status: 'ok', collection: row! } as const;
        });
      } catch (error) {
        if (isTitleTaken(error)) return { status: 'title_taken' };
        throw error;
      }
    },

    async rename(ownerId, id, title) {
      try {
        const [row] = await db
          .update(collections)
          .set({ title, updatedAt: sql`now()` })
          .where(and(eq(collections.id, id), eq(collections.ownerId, ownerId)))
          .returning(collectionColumns);
        return row
          ? { status: 'ok', collection: row }
          : { status: 'not_found' };
      } catch (error) {
        if (isTitleTaken(error)) return { status: 'title_taken' };
        throw error;
      }
    },

    async delete(ownerId, id) {
      const rows = await db
        .delete(collections)
        .where(and(eq(collections.id, id), eq(collections.ownerId, ownerId)))
        .returning({ id: collections.id });
      return rows.length > 0;
    },
  };
}
