import { useState, type ReactNode } from 'react';
import type { Shortcuts } from '../../../../api/src/sessions/service.ts';
import { ApiError } from '../../api.ts';
import {
  ArrowRightIcon,
  BoltIcon,
  RepeatIcon,
} from '../../components/icons.tsx';
import { classes } from '../../lib/classes.ts';
import { primaryHoverClass } from '../../lib/primaryHoverClass.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import type { ShortcutKind } from './useShortcuts.ts';

const warmupSize = 5;

const cardsGrid = (twoCards: boolean) =>
  classes('grid grid-cols-1 gap-4', twoCards && '@min-[640px]:grid-cols-2');

export function ShortcutSkeletons({ count }: { count: number }) {
  const { t } = useI18n();

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={t('dashboard.shortcuts.label')}
      className={cardsGrid(count > 1)}
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="@container flex flex-col rounded-[14px] bg-surface p-4"
        >
          <div
            className="
              flex flex-col gap-3
              @min-[26rem]:flex-row @min-[26rem]:items-center
            "
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <div
                className="
                  size-10 flex-none rounded-[10px] bg-field
                  motion-safe:animate-pulse
                "
              />
              <div className="flex flex-1 flex-col gap-1">
                <div
                  className="
                    h-5.5 w-2/5 rounded-md bg-field
                    motion-safe:animate-pulse
                  "
                />
                <div
                  className="
                    h-5 w-3/5 rounded-md bg-field
                    motion-safe:animate-pulse
                  "
                />
              </div>
            </div>
            <div
              className="
                h-12 w-full flex-none rounded-xl bg-field
                motion-safe:animate-pulse
                @min-[26rem]:w-40
              "
            />
          </div>
        </div>
      ))}
    </div>
  );
}

interface ShortcutCardsProps {
  shortcuts: Shortcuts;
  isGuest: boolean;
  totalQuestions: number;
  onStart: (kind: ShortcutKind) => Promise<void>;
}

interface CardProps {
  icon: ReactNode;
  label: string;
  title: string;
  action: string;
  disabled: boolean;
  onClick: () => void;
}

function ShortcutCard({
  icon,
  label,
  title,
  action,
  disabled,
  onClick,
}: CardProps) {
  return (
    <div
      className="
        @container flex min-w-0 flex-col rounded-2xl border border-line
        bg-surface p-4 backdrop-blur-xl transition-colors duration-150 ease-out
        hover:border-accent/40
      "
    >
      <div
        className="
          flex flex-col gap-3
          @min-[26rem]:flex-row @min-[26rem]:items-center
        "
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className="
              flex size-10 flex-none items-center justify-center rounded-full
              bg-accent-tint text-accent
              shadow-[0_0_14px_-6px_var(--color-accent)]
            "
          >
            {icon}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h3 className="text-base leading-5.5 font-semibold">{label}</h3>
            <p className="text-sm leading-5 font-medium">{title}</p>
          </div>
        </div>
        <button
          type="button"
          disabled={disabled}
          onClick={onClick}
          className={classes(
            `
              flex min-h-12 w-full flex-none cursor-pointer items-center
              justify-center gap-1.5
              @min-[26rem]:w-40
              rounded-full border px-6 text-[15px] font-semibold
              transition-[background-position,scale] duration-300 ease-out
              not-disabled:active:scale-[0.97]
              disabled:cursor-not-allowed disabled:border-line disabled:bg-field
              disabled:text-muted disabled:shadow-none
            `,
            'border-transparent',
            primaryHoverClass,
          )}
        >
          {action}
          <ArrowRightIcon aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function ShortcutCards({
  shortcuts,
  isGuest,
  totalQuestions,
  onStart,
}: ShortcutCardsProps) {
  const { t } = useI18n();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<ClientErrorCode | null>(null);
  const hasMistakes = shortcuts.unknownCount > 0;
  const warmupCount = Math.min(
    warmupSize,
    hasMistakes ? shortcuts.unknownCount : totalQuestions,
  );
  const showReview = !isGuest && shortcuts.hasProgress;

  async function start(kind: ShortcutKind) {
    setStarting(true);
    setError(null);
    try {
      await onStart(kind);
    } catch (thrown) {
      setError(thrown instanceof ApiError ? thrown.code : 'unknown');
    } finally {
      setStarting(false);
    }
  }

  if (totalQuestions === 0) return null;

  return (
    <section
      aria-label={t('dashboard.shortcuts.label')}
      className="flex flex-col gap-3"
    >
      <div className={cardsGrid(showReview)}>
        <ShortcutCard
          icon={<BoltIcon aria-hidden="true" className="size-5" />}
          label={t('dashboard.shortcuts.warmup.label')}
          title={t('dashboard.shortcuts.warmup.title', { count: warmupCount })}
          action={t('dashboard.shortcuts.warmup.start')}
          disabled={starting}
          onClick={() => void start('warmup')}
        />
        {showReview && (
          <ShortcutCard
            icon={<RepeatIcon aria-hidden="true" className="size-5" />}
            label={t('dashboard.shortcuts.review.label')}
            title={t('dashboard.shortcuts.review.title', {
              count: shortcuts.forReviewCount,
            })}
            action={t('dashboard.shortcuts.review.start')}
            disabled={starting || shortcuts.forReviewCount === 0}
            onClick={() => void start('review')}
          />
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {t(errorKey(error))}
        </p>
      )}
    </section>
  );
}
