import type { HistoryEntry } from '../../../../api/src/history/service.ts';
import { TrashIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { sessionScorePercent } from '../../lib/percent.ts';

interface HistoryItemProps {
  session: HistoryEntry;
  disabled: boolean;
  onDelete: () => void;
}

export function HistoryItem({ session, disabled, onDelete }: HistoryItemProps) {
  const { t, language } = useI18n();
  const date = new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(session.finishedAt));
  const counts = [
    ['session.rating.known', session.knownCount],
    ['session.rating.unknown', session.unknownCount],
    ['session.rating.forReview', session.forReviewCount],
    ['session.result.skipped', session.skippedCount],
  ] as const;
  const total = counts.reduce((sum, [, value]) => sum + value, 0);
  const percent = sessionScorePercent({
    known: session.knownCount,
    skipped: session.skippedCount,
    total,
  });

  return (
    <article className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap gap-x-3 text-[13px] text-muted">
            <span>{date}</span>
            <span>
              {t(
                session.mode === 'quiz'
                  ? 'dashboard.mode.quiz'
                  : 'dashboard.mode.selfCheck',
              )}
            </span>
          </div>
          <h2 className="text-base font-semibold wrap-break-word">
            {session.topics.map((topic) => topic.name[language]).join(', ')}
          </h2>
        </div>
        <div className="flex flex-none flex-col items-end">
          <b className="text-2xl">{percent === null ? '—' : `${percent}%`}</b>
          <span className="text-xs text-muted">{t('history.result')}</span>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <dl className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          {counts.map(([label, value]) => (
            <div key={label} className="flex gap-1.5">
              <dt className="text-muted">{t(label)}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        <button
          type="button"
          aria-label={t('history.delete', { date })}
          disabled={disabled}
          onClick={onDelete}
          className="
            flex size-10 flex-none cursor-pointer items-center justify-center
            rounded-lg text-muted
            disabled:cursor-wait disabled:opacity-50
          "
        >
          <TrashIcon className="size-4" />
        </button>
      </div>
    </article>
  );
}
