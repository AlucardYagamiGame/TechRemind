// The frame of the auth screens: header with the logo and the language, a centred card, footer.
import type { ReactNode } from 'react';
import { LogoIcon } from '../../components/icons.tsx';
import { LanguageToggle } from '../../components/LanguageToggle.tsx';
import { useI18n } from '../../hooks/useI18n.ts';

export function AuthLayout({ children }: { children: ReactNode }) {
  const { t } = useI18n();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex min-h-16 items-center justify-between gap-2 border-b border-line bg-header px-4">
        <div className="flex items-center gap-2.5">
          <div className="flex size-8.5 items-center justify-center rounded-[9px] bg-accent text-white">
            <LogoIcon className="size-5" />
          </div>
          <span className="text-[19px] font-bold tracking-[-0.01em]">{t('app.name')}</span>
        </div>
        <LanguageToggle />
      </header>

      <main className="flex flex-1 items-start justify-center px-4">
        <div className="w-full max-w-110 pt-6 pb-10">
          {/* On a phone the content has no card around it. */}
          <div className="flex flex-col gap-5 px-4 py-6 min-[600px]:rounded-card min-[600px]:border min-[600px]:border-line min-[600px]:bg-surface min-[600px]:p-8">
            {children}
          </div>
        </div>
      </main>

      <footer className="flex justify-between gap-4 border-t border-line-subtle p-4 text-xs text-muted">
        <span>{t('app.name')}</span>
        <span>{t('app.footerYear', { year: new Date().getFullYear() })}</span>
      </footer>
    </div>
  );
}
