import { useEffect, useRef } from 'react';
import { saveHistory } from '../../api.ts';
import { collectionIdOf } from '../../lib/collectionTopic.ts';
import { useSession } from './SessionContext.ts';
import type { Outcome, Session } from './sessionReducer.ts';

export function HistorySaver() {
  const { session } = useSession();
  const saved = useRef<Session | null>(null);

  useEffect(() => {
    if (!session?.finished || !session.viewer || saved.current === session)
      return;
    saved.current = session;
    const topicSlugs = session.topics
      .map((topic) => topic.slug)
      .filter((slug) => collectionIdOf(slug) === null);
    const collectionIds = session.topics.flatMap(
      (topic) => collectionIdOf(topic.slug) ?? [],
    );
    if (topicSlugs.length + collectionIds.length === 0) return;
    const count = (outcome: Outcome) =>
      session.outcomes.filter((item) => item === outcome).length;
    saveHistory({
      mode: session.mode,
      topicSlugs,
      collectionIds,
      knownCount: count('known'),
      unknownCount: count('unknown'),
      forReviewCount: count('for_review'),
      skippedCount: count('skipped'),
    }).catch(() => undefined);
  }, [session]);

  return null;
}
