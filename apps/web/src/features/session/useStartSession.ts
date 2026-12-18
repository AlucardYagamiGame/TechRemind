import { useNavigate } from 'react-router';
import { createSession } from '../../api.ts';
import { collectionIdOf } from '../../lib/collectionTopic.ts';
import { useSession } from './SessionContext.ts';
import type { SessionStart, SessionTopic } from './sessionReducer.ts';
import { useOnPage } from './useOnPage.ts';

interface StartSessionInput {
  mode: SessionStart['mode'];
  topics: SessionTopic[];
  count: number;
}

export function useStartSession() {
  const { start } = useSession();
  const navigate = useNavigate();
  const onPage = useOnPage();

  return async ({ mode, topics, count }: StartSessionInput) => {
    const collectionIds = topics.flatMap(
      (topic) => collectionIdOf(topic.slug) ?? [],
    );
    const { questions } = await createSession({
      mode,
      topicSlugs: topics
        .filter((topic) => collectionIdOf(topic.slug) === null)
        .map((topic) => topic.slug),
      ...(collectionIds.length > 0 ? { collectionIds } : {}),
      count,
    });
    if (!onPage.current) return;

    start({ mode, topics, questions });
    navigate('/session');
  };
}
