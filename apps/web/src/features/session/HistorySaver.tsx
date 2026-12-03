import { useEffect, useRef } from 'react';
import { saveHistory } from '../../api.ts';
import { useSession } from './SessionContext.ts';
import type { Outcome, Session } from './sessionReducer.ts';

export function HistorySaver() {
  const { session } = useSession();
  const saved = useRef<Session | null>(null);

  useEffect(() => {
    if (!session?.finished || !session.viewer || saved.current === session)
      return;
    saved.current = session;
    const count = (outcome: Outcome) =>
      session.outcomes.filter((item) => item === outcome).length;
    saveHistory({
      mode: session.mode,
      topicSlugs: session.topics.map((topic) => topic.slug),
      knownCount: count('known'),
      unknownCount: count('unknown'),
      forReviewCount: count('for_review'),
      skippedCount: count('skipped'),
    }).catch(() => undefined);
  }, [session]);

  return null;
}
