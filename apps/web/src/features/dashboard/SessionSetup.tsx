import { useId, type CSSProperties } from 'react';
import type { TopicSummary } from '../../../../api/src/topics/service.ts';
import { Button } from '../../components/Button.tsx';
import { CloseIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { matchingPreset, presetOptions } from './presets.ts';
import type { Mode } from './useTopicSelection.ts';
import { classes } from '../../lib/classes.ts';
import { primaryHoverClass } from '../../lib/primaryHoverClass.ts';

interface SessionSetupProps {
  id: string;
  sheetOpen: boolean;
  starting: boolean;
  startError: string | null;
  onCloseSheet: () => void;
  onStart: () => void;
  mode: Mode;
  selectedTopics: TopicSummary[];
  count: number;
  available: number;
  onCountChange: (count: number) => void;
  onRemove: (slug: string) => void;
  onClearAll: () => void;
}

export function SessionSetup({
  id,
  sheetOpen,
  starting,
  startError,
  onCloseSheet,
  onStart,
  mode,
  selectedTopics,
  count,
  available,
  onCountChange,
  onRemove,
  onClearAll,
}: SessionSetupProps) {
  const { t, language } = useI18n();
  const titleId = useId();
  const sliderId = useId();
  const empty = selectedTopics.length === 0;
  const active = matchingPreset(count, available);

  return (
    <aside
      id={id}
      aria-labelledby={titleId}
      className={classes(
        `
          flex-col gap-4.5 rounded-2xl border border-line bg-surface p-5
          max-lg:mx-auto max-lg:w-full max-lg:max-w-120
          lg:sticky lg:top-22 lg:flex
          fit-screen:max-h-full
        `,
        sheetOpen ? 'flex' : 'hidden',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id={titleId} className="text-lg font-semibold">
            {t('dashboard.setup.title')}
          </h2>
          <span className="text-[13px] text-muted">
            {t('dashboard.setup.mode', {
              mode: t(
                mode === 'quiz'
                  ? 'dashboard.mode.quiz'
                  : 'dashboard.mode.selfCheck',
              ),
            })}
          </span>
        </div>
        {sheetOpen && (
          <button
            type="button"
            aria-label={t('dashboard.setup.close')}
            onClick={onCloseSheet}
            className="
              -mt-1.5 -mr-2 flex size-10 flex-none cursor-pointer items-center
              justify-center rounded-[10px] bg-field
              lg:hidden
            "
          >
            <CloseIcon className="size-3.5" />
          </button>
        )}
      </div>

      <div
        className="
          flex flex-col gap-4.5
          fit-screen:min-h-0
        "
      >
        <div className="flex shrink-0 flex-col gap-2.5 select-none">
          <div className="flex items-baseline justify-between">
            <label htmlFor={sliderId} className="text-sm">
              {t('dashboard.setup.questions')}
            </label>
            <b className="text-[22px]">{count}</b>
          </div>
          <input
            id={sliderId}
            type="range"
            min={1}
            max={Math.max(available, 1)}
            value={count}
            disabled={empty}
            onChange={(event) => onCountChange(Number(event.target.value))}
            style={
              {
                '--fill': available > 1 ? (count - 1) / (available - 1) : 0,
              } as CSSProperties
            }
            className="range w-full"
          />
          <div
            aria-hidden="true"
            className="flex justify-between text-xs text-muted"
          >
            <span>1</span>
            <span>{Math.max(available, 1)}</span>
          </div>
          <div
            role="group"
            aria-label={t('dashboard.setup.presets')}
            className="grid grid-cols-2 gap-2"
          >
            {presetOptions(available).map(({ preset, value, disabled }) => {
              const pressed = !disabled && active === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={pressed}
                  disabled={disabled}
                  onClick={() => onCountChange(value)}
                  className={classes(
                    `
                      flex min-h-10 cursor-pointer items-center justify-between
                      rounded-[10px] border px-3 text-[13px] font-medium
                      disabled:cursor-not-allowed disabled:opacity-40
                    `,
                    pressed
                      ? 'border-accent bg-accent-tint text-accent'
                      : 'border-line text-muted',
                  )}
                >
                  <span>{t(`dashboard.preset.${preset}`)}</span> <b>{value}</b>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="
            flex flex-col gap-1.5 border-t border-line-subtle pt-3.5
            fit-screen:min-h-0
          "
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              {t('dashboard.setup.selectedTopics', {
                count: selectedTopics.length,
              })}
            </h3>
            {!empty && (
              <button
                type="button"
                onClick={onClearAll}
                className="
                  min-h-8 cursor-pointer px-1 text-[13px] font-medium
                  text-accent
                "
              >
                {t('dashboard.setup.clearAll')}
              </button>
            )}
          </div>
          {empty ? (
            <p className="text-[13px] leading-5 text-muted">
              {t('dashboard.setup.noTopics')}
            </p>
          ) : (
            <ul
              className="
                flex flex-col gap-1.5
                fit-screen:min-h-0 fit-screen:overflow-y-auto
                fit-screen:[scrollbar-color:var(--color-line)_transparent]
                fit-screen:scrollbar-gutter-stable fit-screen:scrollbar-thin
              "
            >
              {selectedTopics.map((topic) => (
                <li
                  key={topic.slug}
                  className="flex min-h-9 items-center gap-2.5"
                >
                  <span
                    aria-hidden="true"
                    className="size-1.5 flex-none rounded-full bg-accent"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {topic.name[language]}
                  </span>
                  <button
                    type="button"
                    aria-label={t('dashboard.setup.remove', {
                      name: topic.name[language],
                    })}
                    onClick={() => onRemove(topic.slug)}
                    className="
                      flex size-8 flex-none cursor-pointer items-center
                      justify-center rounded-lg text-muted
                    "
                  >
                    <CloseIcon className="size-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <Button
        className={classes('shrink-0', primaryHoverClass)}
        disabled={empty || starting}
        onClick={onStart}
      >
        {t(starting ? 'dashboard.setup.starting' : 'dashboard.setup.start')}
      </Button>
      <div
        aria-live="polite"
        className="
          text-center text-[13px] text-danger
          empty:hidden
        "
      >
        {startError}
      </div>
    </aside>
  );
}
