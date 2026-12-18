import { useI18n } from '../../hooks/useI18n.ts';

export function SessionProgress({
  number,
  total,
}: {
  number: number;
  total: number;
}) {
  const { t } = useI18n();

  return (
    <div
      role="progressbar"
      aria-label={t('session.progress')}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={number}
      className="h-1.5 overflow-hidden rounded-full bg-raised"
    >
      <div
        className="
          h-1.5 rounded-full bg-linear-to-r from-action to-accent
          shadow-[0_0_8px_-2px_var(--color-accent)] transition-[width]
          duration-500 ease-out
          motion-reduce:transition-none
        "
        style={{ width: `${(number / total) * 100}%` }}
      />
    </div>
  );
}
