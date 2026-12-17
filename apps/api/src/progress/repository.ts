import { and, eq, isNull, or } from 'drizzle-orm';
import type { Db } from '../db/client.ts';
import { questionProgress, questions } from '../db/schema.ts';
import type { SavedStatus } from '../domain/decay.ts';

export interface ProgressRecord {
  userId: string;
  questionId: string;
  status: SavedStatus;
  statusUpdatedAt: Date;
}

export interface ProgressRepository {
  canSaveProgress(userId: string, questionId: string): Promise<boolean>;
  saveStatus(record: ProgressRecord): Promise<void>;
}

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
    },
  };
}
