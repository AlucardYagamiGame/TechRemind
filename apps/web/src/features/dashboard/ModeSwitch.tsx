import { useI18n } from '../../hooks/useI18n.ts';
import type { Mode } from './useTopicSelection.ts';
import { classes } from '../../lib/classes.ts';

const modes = [
  { mode: 'self_check', label: 'dashboard.mode.selfCheck' },
  { mode: 'quiz', label: 'dashboard.mode.quiz' },
] as const;

export function ModeSwitch({
  mode,
  onChange,
}: {
  mode: Mode;
  onChange: (mode: Mode) => void;
}) {
  const { t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t('dashboard.mode.label')}
      className="
        relative grid grid-cols-2 gap-1 rounded-full border border-line
        bg-surface p-1 backdrop-blur-md select-none
      "
    >
      <span
        aria-hidden="true"
        className={classes(
          `
            absolute inset-y-1 left-1 w-[calc(50%-0.375rem)] rounded-full
            bg-raised transition-transform duration-200 ease-out
            motion-reduce:transition-none
          `,
          mode === 'quiz' && 'translate-x-[calc(100%+0.25rem)]',
        )}
      />
      {modes.map((item) => (
        <button
          key={item.mode}
          type="button"
          aria-pressed={mode === item.mode}
          onClick={() => onChange(item.mode)}
          className={classes(
            `
              relative min-h-9 cursor-pointer rounded-full px-4.5 text-sm
              font-semibold transition-colors duration-200
            `,
            mode === item.mode ? 'text-ink' : 'text-muted',
          )}
        >
          {t(item.label)}
        </button>
      ))}
    </div>
  );
}
