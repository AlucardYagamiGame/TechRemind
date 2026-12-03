import { useMemo, useReducer, type ReactNode } from 'react';
import { SessionContext, type SessionStore } from './SessionContext.ts';
import { sessionReducer } from './sessionReducer.ts';

export function SessionProvider({
  viewer,
  children,
}: {
  viewer: string | null;
  children: ReactNode;
}) {
  const [stored, dispatch] = useReducer(sessionReducer, null);
  const session = stored?.viewer === viewer ? stored : null;

  const value = useMemo<SessionStore>(
    () => ({
      session,
      start: (start) => dispatch({ type: 'start', viewer, start }),
      answer: (status) => dispatch({ type: 'answer', status }),
      next: () => dispatch({ type: 'next' }),
      finish: () => dispatch({ type: 'finish' }),
    }),
    [session, viewer],
  );

  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
