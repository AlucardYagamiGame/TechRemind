import type { DecayTtls } from '../domain/decay.ts';
import { readinessPercent } from '../domain/readiness.ts';
import type { TopicsRepository } from './repository.ts';

export interface LocalizedText {
  uk: string;
  en: string;
}

export interface TopicSummary {
  slug: string;
  name: LocalizedText;
  description: LocalizedText;
  quizEnabled: boolean;
  questionCount: number;
  reviewedCount?: number;
  readinessPercent?: number;
}

export interface TopicsService {
  listTopics(userId?: string): Promise<TopicSummary[]>;
}

export interface TopicsServiceOptions {
  repository: TopicsRepository;
  ttls: DecayTtls;
  now?: () => Date;
}

export function createTopicsService(
  options: TopicsServiceOptions,
): TopicsService {
  const { repository, ttls } = options;
  const now = options.now ?? (() => new Date());

  return {
    async listTopics(userId) {
      const rows = await repository.listTopics();
      const progress = userId
        ? await repository.listProgress(userId)
        : undefined;
      const current = now();

      return rows.map((row) => {
        const summary: TopicSummary = {
          slug: row.slug,
          name: { uk: row.nameUk, en: row.nameEn },
          description: { uk: row.descriptionUk, en: row.descriptionEn },
          quizEnabled: row.quizEnabled,
          questionCount: row.questionCount,
        };
        if (!progress) return summary;

        const reviewed = progress.filter((item) => item.topicId === row.id);
        return {
          ...summary,
          reviewedCount: reviewed.length,
          readinessPercent: readinessPercent(
            reviewed,
            row.questionCount,
            current,
            ttls,
          ),
        };
      });
    },
  };
}
