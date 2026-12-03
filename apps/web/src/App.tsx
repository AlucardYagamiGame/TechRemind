import { Navigate, Route, Routes } from 'react-router';
import { AuthProvider } from './features/auth/AuthProvider.tsx';
import { LoginPage } from './features/auth/LoginPage.tsx';
import { ProfilePage } from './features/auth/ProfilePage.tsx';
import { RegisterPage } from './features/auth/RegisterPage.tsx';
import { VerifyEmailPage } from './features/auth/VerifyEmailPage.tsx';
import { SessionPage } from './features/session/SessionPage.tsx';
import { SessionResultPage } from './features/session/SessionResultPage.tsx';
import { AnalyticsRoute } from './AnalyticsRoute.tsx';
import { HistoryRoute } from './HistoryRoute.tsx';
import { HomePage } from './HomePage.tsx';
import { I18nProvider } from './i18n/I18nProvider.tsx';
import { SessionRoot } from './SessionRoot.tsx';

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <SessionRoot>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/session" element={<SessionPage />} />
            <Route path="/session/result" element={<SessionResultPage />} />
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/history" element={<HistoryRoute />} />
            <Route path="/analytics" element={<AnalyticsRoute />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </SessionRoot>
      </AuthProvider>
    </I18nProvider>
  );
}
