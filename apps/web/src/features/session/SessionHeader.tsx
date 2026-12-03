import { CloseIcon, LogoIcon } from '../../components/icons.tsx';
import { LanguageToggle } from '../../components/LanguageToggle.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import type { Session } from './sessionReducer.ts';

interface SessionHeaderProps {
  mode: Session['mode'];
  number: number;
  total: number;
  onFinish: () => void;
}

export function SessionHeader({
  mode,
  number,
  total,
  onFinish,
}: SessionHeaderProps) {
  const { t } = useI18n();

  return (
    <header className="border-b border-line bg-header">
      <div
        className="
          mx-auto flex w-full max-w-180 flex-col gap-2.5 px-4 py-3
          min-[600px]:px-6
        "
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="
                flex size-7.5 flex-none items-center justify-center rounded-lg
                bg-accent text-white
              "
            >
              <LogoIcon className="size-4.5" />
            </div>
            <div className="flex flex-col">
              <span className="text-[15px] font-semibold">
                {t(
                  mode === 'quiz'
                    ? 'dashboard.mode.quiz'
                    : 'dashboard.mode.selfCheck',
                )}
              </span>
              <span className="text-[13px] text-muted">
                {t('session.questionNumber', { number, total })}
              </span>
            </div>
          </div>
          <div className="ml-auto flex flex-none items-center gap-2">
            <LanguageToggle />
            <button
              type="button"
              onClick={onFinish}
              className="
                flex min-h-10 min-w-10 cursor-pointer items-center
                justify-center rounded-[10px] border border-line bg-surface
                text-sm font-medium
                min-[600px]:px-4
              "
            >
              <CloseIcon
                aria-hidden="true"
                className="
                  size-4.5
                  min-[600px]:hidden
                "
              />
              <span
                className="
                  sr-only
                  min-[600px]:not-sr-only
                "
              >
                {t('session.finish')}
              </span>
            </button>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label={t('session.progress')}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={number}
          className="h-1 overflow-hidden rounded-xs bg-raised"
        >
          <div
            className="h-1 rounded-xs bg-accent"
            style={{ width: `${(number / total) * 100}%` }}
          />
        </div>
      </div>
    </header>
  );
}
