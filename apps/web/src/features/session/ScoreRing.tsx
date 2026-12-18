import { useI18n } from '../../hooks/useI18n.ts';

const ringLength = 2 * Math.PI * 70;

export function ScoreRing({ percent }: { percent: number | null }) {
  const { t } = useI18n();

  return (
    <div className="relative size-40">
      <svg
        viewBox="0 0 160 160"
        role="img"
        aria-label={
          percent === null
            ? t('session.result.noAnswers')
            : t('session.result.ring', { percent })
        }
        fill="none"
        strokeWidth="10"
        className="size-40 -rotate-90"
      >
        <circle cx="80" cy="80" r="70" className="stroke-raised" />
        {percent !== null && percent > 0 && (
          <circle
            cx="80"
            cy="80"
            r="70"
            strokeLinecap="round"
            strokeDasharray={`${(percent / 100) * ringLength} ${ringLength}`}
            className="stroke-accent drop-shadow-[0_0_3px_var(--color-accent)]"
          />
        )}
      </svg>
      <span
        aria-hidden="true"
        className="
          absolute inset-0 flex items-center justify-center text-[40px]
          font-semibold tracking-[-0.04em]
        "
      >
        {percent === null ? '—' : `${percent}%`}
      </span>
    </div>
  );
}
