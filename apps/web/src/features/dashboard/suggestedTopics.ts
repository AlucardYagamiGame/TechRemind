import type { TopicSummary } from '../../../../api/src/topics/service.ts';
import type { Language } from '../../lib/language.ts';

export type SuggestedTopic = TopicSummary & { readinessPercent: number };

const limit = 3;

const hasReadiness = (topic: TopicSummary): topic is SuggestedTopic =>
  topic.readinessPercent !== undefined;

export function suggestedTopics(
  topics: TopicSummary[],
  language: Language,
): SuggestedTopic[] {
  return topics
    .filter(hasReadiness)
    .sort(
      (a, b) =>
        a.readinessPercent - b.readinessPercent ||
        a.name[language].localeCompare(b.name[language], language, {
          sensitivity: 'accent',
        }),
    )
    .slice(0, limit);
}
