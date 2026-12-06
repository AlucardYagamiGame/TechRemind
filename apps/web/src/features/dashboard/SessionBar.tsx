import type { Ref } from 'react';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';

interface SessionBarProps {
  topicCount: number;
  count: number;
  panelId: string;
  openerRef: Ref<HTMLButtonElement>;
  starting: boolean;
  startError: string | null;
  onOpenSettings: () => void;
  onStart: () => void;
}

export function SessionBar({
  topicCount,
  count,
  panelId,
  openerRef,
  starting,
  startError,
  onOpenSettings,
  onStart,
}: SessionBarProps) {
  const { t } = useI18n();
  const empty = topicCount === 0;

  return (
    <section
      aria-label={t('dashboard.bar.label')}
      className="
        sticky bottom-12.25 z-20 border-t border-line bg-canvas/96 px-4 pt-2.5
        pb-3
        min-[600px]:px-6 min-[600px]:py-3
        min-[1024px]:hidden
      "
    >
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col items-start gap-0.5">
          <span className="max-w-full truncate text-[15px] font-semibold">
            {empty
              ? t('dashboard.bar.empty')
              : t('dashboard.bar.summary', { topics: topicCount, count })}
          </span>
          <button
            ref={openerRef}
            type="button"
            aria-expanded="false"
            aria-controls={panelId}
            disabled={empty}
            onClick={onOpenSettings}
            className="
              inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-lg
              border border-line bg-surface pr-2.5 pl-2 text-[13px]
              font-semibold text-accent
              disabled:cursor-not-allowed disabled:text-muted
            "
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              aria-hidden="true"
              className="size-3.75"
            >
              <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
              <circle cx="16" cy="7" r="2" />
              <circle cx="10" cy="17" r="2" />
            </svg>
            {t('dashboard.bar.settings')}
          </button>
        </div>
        <Button
          disabled={empty || starting}
          onClick={onStart}
          className="flex-none px-5"
        >
          {starting ? (
            t('dashboard.setup.starting')
          ) : (
            <>
              <span
                className="
                  hidden
                  min-[600px]:inline
                "
              >
                {t('dashboard.setup.start')}
              </span>
              <span className="min-[600px]:hidden">
                {t('dashboard.bar.start')}
              </span>
            </>
          )}
        </Button>
      </div>
      <div
        aria-live="polite"
        className="
          pt-2 text-center text-[13px] text-danger
          empty:hidden
        "
      >
        {startError}
      </div>
    </section>
  );
}
