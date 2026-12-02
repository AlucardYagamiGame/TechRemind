import type { TopicSummary } from '../../../../api/src/topics/service.ts';
import { useI18n } from '../../hooks/useI18n.ts';

const ringLength = 2 * Math.PI * 22;

function ReadinessRing({ percent }: { percent: number }) {
  const { t } = useI18n();

  return (
    <div className="relative size-13 flex-none">
      <svg viewBox="0 0 52 52" fill="none" strokeWidth="4" role="img" aria-label={t('dashboard.topic.readiness', { percent })}>
        <circle cx="26" cy="26" r="22" className="stroke-raised" />
        {percent > 0 && (
          <circle
            cx="26"
            cy="26"
            r="22"
            className="stroke-accent"
            strokeLinecap="round"
            strokeDasharray={`${(percent / 100) * ringLength} ${ringLength}`}
            transform="rotate(-90 26 26)"
          />
        )}
      </svg>
      <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center text-[13px] font-bold">
        {percent}%
      </span>
    </div>
  );
}

export function TopicCard({ topic }: { topic: TopicSummary }) {
  const { t, language } = useI18n();
  const { reviewedCount, readinessPercent, questionCount, quizEnabled } = topic;

  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-[14px] border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h3 className="text-base leading-5.5 font-semibold">{topic.name[language]}</h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted">
            <span>{t('dashboard.topic.questions', { count: questionCount })}</span>
            <span
              className={`rounded-md px-2 py-0.5 font-medium ${quizEnabled ? 'bg-success-surface text-success' : 'bg-field text-muted'}`}
            >
              {t(quizEnabled ? 'dashboard.topic.quizReady' : 'dashboard.topic.quizInDevelopment')}
            </span>
          </div>
        </div>
        {readinessPercent !== undefined && <ReadinessRing percent={readinessPercent} />}
      </div>
      {reviewedCount !== undefined && (
        <p className="border-t border-line-subtle pt-2.5 text-xs text-muted">
          {t('dashboard.topic.reviewed', { reviewed: reviewedCount, total: questionCount })}
        </p>
      )}
    </li>
  );
}
