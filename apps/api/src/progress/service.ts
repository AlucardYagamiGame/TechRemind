import { effectiveStatus } from '../domain/decay.ts';
import type { DecayTtls, SavedStatus } from '../domain/decay.ts';
import { AppError } from '../http/errors.ts';
import type { ProgressRepository } from './repository.ts';

export interface SavedProgress {
  questionId: string;
  status: SavedStatus;
  statusUpdatedAt: string;
}

export interface ActivityDay {
  date: string;
  count: number;
}

export interface ActivityTopic {
  id: string;
  slug: string;
  name: { uk: string; en: string };
  known: number;
  total: number;
  fadesToday: number;
  fadesNext7: number;
  practisedDaysAgo: number;
}

export interface Activity {
  days: ActivityDay[];
  topics: ActivityTopic[];
  practisedToday: boolean;
}

export interface ProgressService {
  saveStatus(
    userId: string,
    questionId: string,
    status: SavedStatus,
  ): Promise<SavedProgress>;
  getActivity(userId: string): Promise<Activity>;
}

export interface ProgressServiceOptions {
  repository: ProgressRepository;
  ttls: DecayTtls;
  now?: () => Date;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const YEAR_DAYS = 365;

export function createProgressService(
  options: ProgressServiceOptions,
): ProgressService {
  const { repository, ttls } = options;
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

    async getActivity(userId) {
      const current = now();
      const today = current.toISOString().slice(0, 10);
      const since = new Date(current.getTime() - (YEAR_DAYS - 1) * DAY_MS)
        .toISOString()
        .slice(0, 10);
      const [dayRows, topicRows, progress] = await Promise.all([
        repository.listActivityDays(userId, since),
        repository.listActivityTopics(),
        repository.listActivityProgress(userId),
      ]);

      const topics = topicRows.flatMap((row) => {
        const items = progress.filter((item) => item.topicId === row.id);
        if (items.length === 0) return [];
        const knownAt = (at: Date) =>
          items.filter(
            (item) =>
              effectiveStatus(item.status, item.statusUpdatedAt, at, ttls) ===
              'known',
          ).length;
        const known = knownAt(current);
        const latest = Math.max(
          ...items.map((item) => item.statusUpdatedAt.getTime()),
        );
        return [
          {
            id: row.id,
            slug: row.slug,
            name: { uk: row.nameUk, en: row.nameEn },
            known,
            total: row.questionCount,
            fadesToday: known - knownAt(new Date(current.getTime() + DAY_MS)),
            fadesNext7:
              known - knownAt(new Date(current.getTime() + 7 * DAY_MS)),
            practisedDaysAgo: Math.floor((current.getTime() - latest) / DAY_MS),
          },
        ];
      });

      return {
        days: dayRows.map((row) => ({
          date: row.day,
          count: row.answerCount,
        })),
        topics,
        practisedToday: dayRows.some((row) => row.day === today),
      };
    },
  };
}
