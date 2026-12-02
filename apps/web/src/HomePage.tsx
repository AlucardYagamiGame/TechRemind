import { useAuth } from './features/auth/AuthContext.ts';
import { DashboardPage } from './features/dashboard/DashboardPage.tsx';

export function HomePage() {
  const { user } = useAuth();

  return <DashboardPage isGuest={!user} />;
}
