import type { ReactNode } from 'react';
import { useAuth } from './features/auth/AuthContext.ts';
import { HistorySaver } from './features/session/HistorySaver.tsx';
import { SessionProvider } from './features/session/SessionProvider.tsx';

export function SessionRoot({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  return (
    <SessionProvider viewer={user?.email ?? null}>
      <HistorySaver />
      {children}
    </SessionProvider>
  );
}
