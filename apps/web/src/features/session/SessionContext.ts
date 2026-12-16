import { createContext, useContext } from 'react';
import type { AnswerStatus, Session, SessionStart } from './sessionReducer.ts';

export interface SessionStore {
  session: Session | null;
  checking: boolean;
  start: (start: SessionStart) => void;
  answer: (status: AnswerStatus) => void;
  next: () => void;
  finish: () => void;
}

export const SessionContext = createContext<SessionStore | null>(null);

export function useSession(): SessionStore {
  const store = useContext(SessionContext);
  if (!store) throw new Error('useSession must be used inside SessionProvider');
  return store;
}
