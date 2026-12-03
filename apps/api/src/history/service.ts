import { AppError } from '../http/errors.ts';
import type { LocalizedText } from '../topics/service.ts';
import type { HistoryRepository } from './repository.ts';
import type { SaveHistoryInput } from './schemas.ts';

export const historyTtlDays = 30;

const dayMs = 24 * 60 * 60 * 1000;

export interface HistoryEntry {
  id: string;
  mode: SaveHistoryInput['mode'];
  topics: { slug: string; name: LocalizedText }[];
  knownCount: number;
  unknownCount: number;
  forReviewCount: number;
  skippedCount: number;
  finishedAt: string;
}

export interface HistoryList {
  sessions: HistoryEntry[];
}

export interface HistoryService {
  save(userId: string, input: SaveHistoryInput): Promise<void>;
  list(userId: string): Promise<HistoryList>;
  clear(userId: string): Promise<void>;
  remove(userId: string, id: string): Promise<void>;
}

export interface HistoryServiceOptions {
  repository: HistoryRepository;
  now?: () => Date;
}

export function createHistoryService(
  options: HistoryServiceOptions,
): HistoryService {
  const { repository } = options;
  const now = options.now ?? (() => new Date());
  const dropExpired = (userId: string, date: Date) =>
    repository.deleteOlderThan(
      userId,
      new Date(date.getTime() - historyTtlDays * dayMs),
    );

  return {
    async save(userId, { topicSlugs, ...counts }) {
      const slugs = [...new Set(topicSlugs)];
      const found = await repository.findTopicsBySlugs(slugs);
      if (found.length !== slugs.length)
        throw new AppError('not_found', 'Topic not found');

      const finishedAt = now();
      await dropExpired(userId, finishedAt);
      await repository.insert({
        ...counts,
        userId,
        topicIds: found.map((topic) => topic.id),
        finishedAt,
      });
    },

    async list(userId) {
      await dropExpired(userId, now());
      const records = await repository.list(userId);
      const ids = [...new Set(records.flatMap((record) => record.topicIds))];
      const topics =
        ids.length > 0 ? await repository.findTopicsByIds(ids) : [];
      const byId = new Map(topics.map((topic) => [topic.id, topic]));

      return {
        sessions: records.map(
          ({
            id,
            mode,
            topicIds,
            knownCount,
            unknownCount,
            forReviewCount,
            skippedCount,
            finishedAt,
          }) => ({
            id,
            mode,
            topics: topicIds.flatMap((topicId) => {
              const topic = byId.get(topicId);
              return topic
                ? [
                    {
                      slug: topic.slug,
                      name: { uk: topic.nameUk, en: topic.nameEn },
                    },
                  ]
                : [];
            }),
            knownCount,
            unknownCount,
            forReviewCount,
            skippedCount,
            finishedAt: finishedAt.toISOString(),
          }),
        ),
      };
    },

    clear: (userId) => repository.deleteAll(userId),

    async remove(userId, id) {
      if (!(await repository.deleteOne(userId, id)))
        throw new AppError('not_found', 'Session not found');
    },
  };
}
