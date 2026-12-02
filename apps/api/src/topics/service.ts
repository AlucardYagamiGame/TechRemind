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
}

export interface TopicsService {
  listTopics(): Promise<TopicSummary[]>;
}

export function createTopicsService({ repository }: { repository: TopicsRepository }): TopicsService {
  return {
    async listTopics() {
      const rows = await repository.listTopics();
      return rows.map((row) => ({
        slug: row.slug,
        name: { uk: row.nameUk, en: row.nameEn },
        description: { uk: row.descriptionUk, en: row.descriptionEn },
        quizEnabled: row.quizEnabled,
        questionCount: row.questionCount,
      }));
    },
  };
}
