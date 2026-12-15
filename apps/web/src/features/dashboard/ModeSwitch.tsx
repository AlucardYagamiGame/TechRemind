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
        flex gap-1 rounded-xl border border-line bg-surface p-1 select-none
      "
    >
      {modes.map((item) => (
        <button
          key={item.mode}
          type="button"
          aria-pressed={mode === item.mode}
          onClick={() => onChange(item.mode)}
          className={classes(
            `
              min-h-9 flex-1 cursor-pointer rounded-lg px-4.5 text-sm
              font-semibold
              @min-[520px]:flex-none
            `,
            mode === item.mode ? 'bg-raised text-ink' : 'text-muted',
          )}
        >
          {t(item.label)}
        </button>
      ))}
    </div>
  );
}
