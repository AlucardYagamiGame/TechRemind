import { Navigate } from 'react-router';
import { AccountShell } from './features/auth/AccountShell.tsx';
import { useAuth } from './features/auth/AuthContext.ts';
import { HistoryPage } from './features/history/HistoryPage.tsx';

export function HistoryRoute() {
  const { user, checking } = useAuth();

  if (!user) return checking ? null : <Navigate to="/" replace />;

  return (
    <AccountShell fitScreen>
      <HistoryPage />
    </AccountShell>
  );
}
