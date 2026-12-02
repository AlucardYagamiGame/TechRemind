import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { createSession } from '../../api.ts';
import { useSession } from './SessionContext.ts';
import type { SessionStart, SessionTopic } from './sessionReducer.ts';

interface StartSessionInput {
  mode: SessionStart['mode'];
  topics: SessionTopic[];
  count: number;
}

export function useStartSession() {
  const { start } = useSession();
  const navigate = useNavigate();
  const onPage = useRef(true);

  useEffect(() => {
    onPage.current = true;
    return () => {
      onPage.current = false;
    };
  }, []);

  return async ({ mode, topics, count }: StartSessionInput) => {
    const { questions } = await createSession({ mode, topicSlugs: topics.map((topic) => topic.slug), count });
    if (!onPage.current) return;

    start({ mode, topics, questions });
    navigate('/session');
  };
}
