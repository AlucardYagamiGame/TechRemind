import type { ReactNode } from 'react';
import { LogoIcon } from '../../components/icons.tsx';
import { LanguageToggle } from '../../components/LanguageToggle.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { SessionProgress } from './SessionProgress.tsx';
import type { Session } from './sessionReducer.ts';

interface SessionHeaderProps {
  mode: Session['mode'];
  number: number;
  total: number;
  showProgress: boolean;
  corner?: ReactNode;
}

export function SessionHeader({
  mode,
  number,
  total,
  showProgress,
  corner,
}: SessionHeaderProps) {
  const { t } = useI18n();

  return (
    <header
      className="
        sticky top-0 z-40 border-b border-line bg-header
        min-[1024px]:grid min-[1024px]:grid-cols-[1fr_minmax(0,60rem)_1fr]
        min-[1024px]:items-center
      "
    >
      <div
        className="
          mx-auto flex w-full max-w-180 flex-col gap-2.5 px-4 py-3
          min-[600px]:px-6
          min-[1024px]:col-start-2 min-[1024px]:max-w-240
        "
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="
              flex items-center gap-2.5
              min-[1024px]:gap-3
            "
          >
            <div
              className="
                flex size-7.5 flex-none items-center justify-center rounded-lg
                bg-accent text-white
                min-[1024px]:size-10 min-[1024px]:rounded-[10px]
              "
            >
              <LogoIcon
                className="
                  size-4.5
                  min-[1024px]:size-6
                "
              />
            </div>
            <div className="flex flex-col">
              <span
                className="
                  text-[15px] font-semibold
                  min-[1024px]:text-xl
                "
              >
                {t(
                  mode === 'quiz'
                    ? 'dashboard.mode.quiz'
                    : 'dashboard.mode.selfCheck',
                )}
              </span>
              {showProgress && (
                <span className="text-[13px] text-muted">
                  {t('session.questionNumber', { number, total })}
                </span>
              )}
            </div>
          </div>
          <div className="ml-auto flex flex-none items-center gap-2">
            <LanguageToggle />
          </div>
        </div>
        {showProgress && <SessionProgress number={number} total={total} />}
      </div>
      {corner && <div className="justify-self-end px-6">{corner}</div>}
    </header>
  );
}
