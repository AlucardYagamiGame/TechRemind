import { useEffect, useState } from 'react';
import type { QuestionDto } from '../../../../api/src/collections/question-service.ts';
import type { CollectionDto } from '../../../../api/src/collections/service.ts';
import {
  ApiError,
  fetchCollection,
  fetchCollectionQuestions,
} from '../../api.ts';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'not_found' }
  | { status: 'ready'; collection: CollectionDto; questions: QuestionDto[] };

export function useCollectionEditor(id: string) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      fetchCollection(id, signal),
      fetchCollectionQuestions(id, signal),
    ])
      .then(([{ collection }, { questions }]) => {
        if (!signal.aborted)
          setState({ status: 'ready', collection, questions });
      })
      .catch((error: unknown) => {
        if (signal.aborted) return;
        setState(
          error instanceof ApiError && error.status === 404
            ? { status: 'not_found' }
            : { status: 'error' },
        );
      });
    return () => controller.abort();
  }, [id, attempt]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  return { state, retry };
}
