import { useEffect, useMemo, useReducer, type ReactNode } from 'react';
import { SessionContext, type SessionStore } from './SessionContext.ts';
import { sessionReducer } from './sessionReducer.ts';
import {
  clearStoredSession,
  readStoredSession,
  writeStoredSession,
} from './storedSession.ts';

export function SessionProvider({
  viewer,
  checking = false,
  children,
}: {
  viewer: string | null;
  checking?: boolean;
  children: ReactNode;
}) {
  const [stored, dispatch] = useReducer(
    sessionReducer,
    null,
    readStoredSession,
  );
  const session = stored?.viewer === viewer ? stored : null;

  useEffect(() => {
    if (checking) return;
    if (stored && stored.viewer !== viewer) {
      dispatch({ type: 'clear' });
      return;
    }
    if (stored && !stored.finished) writeStoredSession(stored);
    else clearStoredSession();
  }, [stored, viewer, checking]);

  const value = useMemo<SessionStore>(
    () => ({
      session,
      checking,
      start: (start) => dispatch({ type: 'start', viewer, start }),
      answer: (status) => dispatch({ type: 'answer', status }),
      next: () => dispatch({ type: 'next' }),
      finish: () => dispatch({ type: 'finish' }),
    }),
    [session, checking, viewer],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
