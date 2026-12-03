import { useEffect, useState } from 'react';
import type { HistoryEntry } from '../../../../api/src/history/service.ts';
import { deleteHistory, fetchHistory } from '../../api.ts';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; sessions: HistoryEntry[] };

export function useHistory() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailed, setDeleteFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchHistory(controller.signal)
      .then(({ sessions }) => {
        if (!controller.signal.aborted) setState({ status: 'ready', sessions });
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

  async function remove(id?: string) {
    setDeleting(true);
    setDeleteFailed(false);
    try {
      await deleteHistory(id);
      setState((current) =>
        current.status === 'ready'
          ? {
              status: 'ready',
              sessions: id
                ? current.sessions.filter((session) => session.id !== id)
                : [],
            }
          : current,
      );
    } catch {
      setDeleteFailed(true);
    } finally {
      setDeleting(false);
    }
  }

  return { state, retry, remove, deleting, deleteFailed };
}
