import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { LogoIcon } from './icons.tsx';
import { LanguageToggle } from './LanguageToggle.tsx';

interface AppHeaderProps {
  children?: ReactNode;
  languageClass?: string;
}

export function AppHeader({ children, languageClass }: AppHeaderProps) {
  return (
    <header
      className="
        sticky top-0 z-40 flex min-h-16 flex-wrap items-center gap-2 border-b
        border-line bg-header px-4 backdrop-blur-md
      "
    >
      <div className="flex min-w-0 flex-1">
        <Link
          to="/"
          className="flex items-center gap-1.5 rounded-md select-none"
        >
          <LogoIcon className="size-8 flex-none" />
          <span className="text-[21px] font-bold tracking-[-0.01em]">
            Tech
            <span className="text-brand">Remind</span>
          </span>
        </Link>
      </div>
      <div className={languageClass}>
        <LanguageToggle />
      </div>
      {children}
    </header>
  );
}
