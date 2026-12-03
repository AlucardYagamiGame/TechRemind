import { useEffect, useState } from 'react';
import type { TopicSummary } from '../../../../api/src/topics/service.ts';
import { ApiError, fetchTopics } from '../../api.ts';
import type { ClientErrorCode } from '../../i18n/errors.ts';

export type TopicsState =
  | { status: 'loading' }
  | { status: 'ready'; topics: TopicSummary[] }
  | { status: 'error'; code: ClientErrorCode };

export function useTopics(isGuest: boolean) {
  const [state, setState] = useState<TopicsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [wasGuest, setWasGuest] = useState(isGuest);

  useEffect(() => {
    const controller = new AbortController();

    fetchTopics(controller.signal)
      .then(({ topics }) => {
        if (!controller.signal.aborted) setState({ status: 'ready', topics });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({
          status: 'error',
          code: error instanceof ApiError ? error.code : 'unknown',
        });
      });

    return () => controller.abort();
  }, [attempt]);

  function reload() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  if (wasGuest !== isGuest) {
    setWasGuest(isGuest);
    if (isGuest) reload();
  }

  return { state, retry: reload };
}
