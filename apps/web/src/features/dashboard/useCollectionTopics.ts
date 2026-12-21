import { useEffect, useState } from 'react';
import type { CollectionSummaryDto } from '../../../../api/src/collections/service.ts';
import type { TopicSummary } from '../../../../api/src/topics/service.ts';
import { fetchCollections } from '../../api.ts';
import { translate } from '../../i18n/I18nContext.ts';
import { toCollectionSlug } from '../../lib/collectionTopic.ts';

function toTopic(collection: CollectionSummaryDto): TopicSummary {
  const partial =
    collection.translated.uk < collection.questionCount ||
    collection.translated.en < collection.questionCount;
  const counts = {
    uk: collection.translated.uk,
    en: collection.translated.en,
  };
  return {
    slug: toCollectionSlug(collection.id),
    name: { uk: collection.title, en: collection.title },
    description: {
      uk: partial
        ? translate('uk', 'dashboard.collection.partial', counts)
        : '',
      en: partial
        ? translate('en', 'dashboard.collection.partial', counts)
        : '',
    },
    quizEnabled: false,
    questionCount: collection.questionCount,
    reviewedCount: collection.reviewedCount,
    readinessPercent: collection.readinessPercent,
  };
}

export function useCollectionTopics(enabled: boolean): TopicSummary[] {
  const [topics, setTopics] = useState<TopicSummary[]>([]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    fetchCollections(controller.signal)
      .then(({ collections }) => {
        if (!controller.signal.aborted)
          setTopics(
            collections
              .filter((collection) => collection.questionCount > 0)
              .map(toTopic),
          );
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [enabled]);

  return enabled ? topics : [];
}
