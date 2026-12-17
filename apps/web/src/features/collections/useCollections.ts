import { useEffect, useState } from 'react';
import type { CollectionSummaryDto } from '../../../../api/src/collections/service.ts';
import { fetchCollections } from '../../api.ts';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; collections: CollectionSummaryDto[] };

export function useCollections() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchCollections(controller.signal)
      .then(({ collections }) => {
        if (!controller.signal.aborted)
          setState({ status: 'ready', collections });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  return { state, retry };
}
