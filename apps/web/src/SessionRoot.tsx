import type { ReactNode } from 'react';
import { useAuth } from './features/auth/AuthContext.ts';
import { SessionProvider } from './features/session/SessionProvider.tsx';

export function SessionRoot({ children }: { children: ReactNode }) {
  const { user } = useAuth();

  return (
    <SessionProvider viewer={user?.email ?? null}>{children}</SessionProvider>
  );
}
