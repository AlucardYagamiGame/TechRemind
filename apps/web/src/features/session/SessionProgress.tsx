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
      className="h-1 overflow-hidden rounded-xs bg-raised"
    >
      <div
        className="h-1 rounded-xs bg-accent"
        style={{ width: `${(number / total) * 100}%` }}
      />
    </div>
  );
}
