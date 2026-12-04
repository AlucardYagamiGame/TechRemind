import type { ReactNode } from 'react';
import { useI18n } from '../hooks/useI18n.ts';
import { LogoIcon } from './icons.tsx';
import { LanguageToggle } from './LanguageToggle.tsx';

interface AppHeaderProps {
  children?: ReactNode;
  hideLanguageOnSmall?: boolean;
}

export function AppHeader({
  children,
  hideLanguageOnSmall = false,
}: AppHeaderProps) {
  const { t } = useI18n();

  return (
    <header
      className="
        sticky top-0 z-40 flex min-h-16 flex-wrap items-center gap-2 border-b
        border-line bg-header px-4
      "
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        <div
          className="
            flex size-8.5 flex-none items-center justify-center rounded-[9px]
            bg-accent text-white
          "
        >
          <LogoIcon className="size-5" />
        </div>
        <span className="text-[19px] font-bold tracking-[-0.01em]">
          {t('app.name')}
        </span>
      </div>
      <div
        className={
          hideLanguageOnSmall
            ? `
              hidden
              min-[600px]:block
            `
            : undefined
        }
      >
        <LanguageToggle />
      </div>
      {children}
    </header>
  );
}
