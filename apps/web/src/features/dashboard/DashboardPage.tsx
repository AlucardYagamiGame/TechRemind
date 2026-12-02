import { Link } from 'react-router';
import { AppFooter } from '../../components/AppFooter.tsx';
import { AppHeader } from '../../components/AppHeader.tsx';
import { VerifiedBanner } from '../../components/VerifiedBanner.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { TopicList } from './TopicList.tsx';

export function DashboardPage({ isGuest }: { isGuest: boolean }) {
  const { t } = useI18n();

  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader>
        {isGuest && (
          <>
            <Link
              to="/login"
              className="flex min-h-10 items-center rounded-[10px] border border-line bg-surface px-4 text-sm font-medium"
            >
              {t('auth.link.login')}
            </Link>
            <Link
              to="/register"
              className="hidden min-h-10 items-center rounded-[10px] bg-accent-strong px-4 text-sm font-semibold text-white min-[600px]:flex"
            >
              {t('auth.link.createAccount')}
            </Link>
          </>
        )}
      </AppHeader>

      <main className="mx-auto flex w-full max-w-336 flex-1 flex-col gap-6 px-4 py-5 min-[600px]:px-6 min-[600px]:py-7 min-[1024px]:px-8 min-[1024px]:py-8">
        <div className="empty:hidden">
          <VerifiedBanner />
        </div>

        <div className="flex flex-col gap-1.5">
          <h1 className="text-3xl font-bold tracking-[-0.015em]">{t('dashboard.title')}</h1>
          <p className="text-[15px] leading-5.5 text-muted">{t('dashboard.subtitle')}</p>
        </div>

        <TopicList />
      </main>

      <AppFooter />
    </div>
  );
}
