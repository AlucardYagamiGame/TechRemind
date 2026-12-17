import type { SavedStatus } from '../domain/decay.ts';
import { AppError } from '../http/errors.ts';
import type { ProgressRepository } from './repository.ts';

export interface SavedProgress {
  questionId: string;
  status: SavedStatus;
  statusUpdatedAt: string;
}

export interface ProgressService {
  saveStatus(
    userId: string,
    questionId: string,
    status: SavedStatus,
  ): Promise<SavedProgress>;
}

export interface ProgressServiceOptions {
  repository: ProgressRepository;
  now?: () => Date;
}

export function createProgressService(
  options: ProgressServiceOptions,
): ProgressService {
  const { repository } = options;
  const now = options.now ?? (() => new Date());

  return {
    async saveStatus(userId, questionId, status) {
      if (!(await repository.canSaveProgress(userId, questionId)))
        throw new AppError('not_found', 'Question not found');

      const statusUpdatedAt = now();
      await repository.saveStatus({
        userId,
        questionId,
        status,
        statusUpdatedAt,
      });
      return {
        questionId,
        status,
        statusUpdatedAt: statusUpdatedAt.toISOString(),
      };
    },
  };
}
