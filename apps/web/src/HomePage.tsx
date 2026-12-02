import { AccountShell } from './features/auth/AccountShell.tsx';
import { useAuth } from './features/auth/AuthContext.ts';
import { DashboardPage } from './features/dashboard/DashboardPage.tsx';

export function HomePage() {
  const { user } = useAuth();

  return (
    <AccountShell>
      <DashboardPage isGuest={!user} />
    </AccountShell>
  );
}
