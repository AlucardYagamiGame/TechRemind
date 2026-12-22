import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useParams } from 'react-router';
import { NightBackground } from './components/NightBackground.tsx';
import { AnalyticsPage } from './features/analytics/AnalyticsPage.tsx';
import { AccountShell } from './features/auth/AccountShell.tsx';
import { useAuth } from './features/auth/AuthContext.ts';
import { AuthProvider } from './features/auth/AuthProvider.tsx';
import { LoginPage } from './features/auth/LoginPage.tsx';
import { ProfilePage } from './features/auth/ProfilePage.tsx';
import { PasswordResetPage } from './features/auth/PasswordResetPage.tsx';
import { RegisterPage } from './features/auth/RegisterPage.tsx';
import { CollectionEditorPage } from './features/collections/CollectionEditorPage.tsx';
import { CollectionsPage } from './features/collections/CollectionsPage.tsx';
import { ContactPage } from './features/contact/ContactPage.tsx';
import { DashboardPage } from './features/dashboard/DashboardPage.tsx';
import { HistoryPage } from './features/history/HistoryPage.tsx';
import { ProgressPage } from './features/progress/ProgressPage.tsx';
import { HistorySaver } from './features/session/HistorySaver.tsx';
import { SessionPage } from './features/session/SessionPage.tsx';
import { SessionProvider } from './features/session/SessionProvider.tsx';
import { SessionResultPage } from './features/session/SessionResultPage.tsx';
import { useStartSession } from './features/session/useStartSession.ts';
import { useStartShortcut } from './features/session/useStartShortcut.ts';
import { I18nProvider } from './i18n/I18nProvider.tsx';

function SessionRoot({ children }: { children: ReactNode }) {
  const { user, checking } = useAuth();

  return (
    <SessionProvider viewer={user?.email ?? null} checking={checking}>
      <HistorySaver />
      {children}
    </SessionProvider>
  );
}

function HomeRoute() {
  const { user } = useAuth();
  const startSession = useStartSession();
  const startShortcut = useStartShortcut();

  return (
    <AccountShell fitScreen>
      <DashboardPage
        isGuest={!user}
        showCollections={Boolean(user)}
        onStart={startSession}
        onStartShortcut={startShortcut}
      />
    </AccountShell>
  );
}

function HistoryRoute() {
  const { user, checking } = useAuth();

  if (!user) return checking ? null : <Navigate to="/" replace />;

  return (
    <AccountShell fitScreen>
      <HistoryPage />
    </AccountShell>
  );
}

function ActivityRoute() {
  const { user, checking } = useAuth();
  const startSession = useStartSession();

  if (!user) return checking ? null : <Navigate to="/" replace />;

  return (
    <AccountShell fitScreen>
      <ProgressPage
        onPractise={({ slug, name, total }) =>
          void startSession({
            mode: 'self_check',
            topics: [{ slug, name }],
            count: Math.min(20, total),
          }).catch(() => undefined)
        }
      />
    </AccountShell>
  );
}

function ContactRoute() {
  const { user, checking } = useAuth();

  if (!user) return checking ? null : <Navigate to="/" replace />;

  return (
    <AccountShell fitScreen>
      <ContactPage />
    </AccountShell>
  );
}

function AnalyticsRoute() {
  const { user, checking } = useAuth();

  if (!user && checking) return null;
  if (user?.role !== 'admin') return <Navigate to="/" replace />;

  return (
    <AccountShell fitScreen>
      <AnalyticsPage />
    </AccountShell>
  );
}

function CollectionsRoute() {
  const { user, checking } = useAuth();

  if (!user && checking) return null;
  if (!user) return <Navigate to="/" replace />;

  return (
    <AccountShell fitScreen>
      <CollectionsPage />
    </AccountShell>
  );
}

function CollectionEditorRoute() {
  const { user, checking } = useAuth();
  const { id = '' } = useParams();

  if (!user && checking) return null;
  if (!user) return <Navigate to="/" replace />;

  return (
    <AccountShell fitScreen>
      <CollectionEditorPage key={id} id={id} />
    </AccountShell>
  );
}

export default function App() {
  return (
    <I18nProvider>
      <NightBackground />
      <AuthProvider>
        <SessionRoot>
          <Routes>
            <Route path="/" element={<HomeRoute />} />
            <Route path="/session" element={<SessionPage />} />
            <Route path="/session/result" element={<SessionResultPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/activity" element={<ActivityRoute />} />
            <Route path="/history" element={<HistoryRoute />} />
            <Route path="/contact" element={<ContactRoute />} />
            <Route path="/analytics" element={<AnalyticsRoute />} />
            <Route path="/collections" element={<CollectionsRoute />} />
            <Route
              path="/collections/:id"
              element={<CollectionEditorRoute />}
            />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<PasswordResetPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SessionRoot>
      </AuthProvider>
    </I18nProvider>
  );
}
