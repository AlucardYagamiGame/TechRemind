import type { ReactNode } from 'react';
import { AppFooter } from '../../components/AppFooter.tsx';
import { AppHeader } from '../../components/AppHeader.tsx';

interface AuthLayoutProps {
  children: ReactNode;
  aside?: ReactNode;
}

export function AuthLayout({ children, aside }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col">
      <AppHeader />

      <main className="flex flex-1 items-start justify-center px-4">
        <div className="relative w-full max-w-110 pt-6 pb-10">
          <div
            className="
              flex flex-col gap-5 px-4 py-6
              min-[600px]:rounded-card min-[600px]:border
              min-[600px]:border-line min-[600px]:bg-surface min-[600px]:p-8
              min-[600px]:backdrop-blur-xl
            "
          >
            {children}
          </div>
          {aside}
        </div>
      </main>

      <AppFooter />
    </div>
  );
}
