import { AccountShell } from './features/auth/AccountShell.tsx';
import { useAuth } from './features/auth/AuthContext.ts';
import { DashboardPage } from './features/dashboard/DashboardPage.tsx';
import { useStartSession } from './features/session/useStartSession.ts';

export function HomePage() {
  const { user } = useAuth();
  const startSession = useStartSession();

  return (
    <AccountShell fitScreen>
      <DashboardPage isGuest={!user} onStart={startSession} />
    </AccountShell>
  );
}
