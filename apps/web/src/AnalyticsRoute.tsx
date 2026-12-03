import { Navigate } from 'react-router';
import { AnalyticsPage } from './features/analytics/AnalyticsPage.tsx';
import { AccountShell } from './features/auth/AccountShell.tsx';
import { useAuth } from './features/auth/AuthContext.ts';

export function AnalyticsRoute() {
  const { user, checking } = useAuth();

  if (!user && checking) return null;
  if (user?.role !== 'admin') return <Navigate to="/" replace />;

  return (
    <AccountShell>
      <AnalyticsPage />
    </AccountShell>
  );
}
