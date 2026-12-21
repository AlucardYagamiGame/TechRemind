import { useId } from 'react';
import type { TopicSummary } from '../../../../api/src/topics/service.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import { classes } from '../../lib/classes.ts';
import { collectionIdOf } from '../../lib/collectionTopic.ts';

const ringLength = 2 * Math.PI * 22;

function ReadinessRing({ percent }: { percent: number }) {
  const { t } = useI18n();

  return (
    <div className="relative size-13 flex-none">
      <svg
        viewBox="0 0 52 52"
        fill="none"
        strokeWidth="4"
        role="img"
        aria-label={t('dashboard.topic.readiness', { percent })}
      >
        <circle cx="26" cy="26" r="22" className="stroke-raised" />
        {percent > 0 && (
          <circle
            cx="26"
            cy="26"
            r="22"
            className="stroke-accent drop-shadow-[0_0_2px_var(--color-accent)]"
            strokeLinecap="round"
            strokeDasharray={`${(percent / 100) * ringLength} ${ringLength}`}
            transform="rotate(-90 26 26)"
          />
        )}
      </svg>
      <span
        aria-hidden="true"
        className="
          absolute inset-0 flex items-center justify-center text-[13px]
          font-bold
        "
      >
        {percent}%
      </span>
    </div>
  );
}

interface TopicCardProps {
  topic: TopicSummary;
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
}

export function TopicCard({
  topic,
  checked,
  disabled,
  onToggle,
}: TopicCardProps) {
  const { t, language } = useI18n();
  const checkboxId = useId();
  const quizStateId = useId();
  const { reviewedCount, readinessPercent, questionCount, quizEnabled } = topic;
  const isCollection = collectionIdOf(topic.slug) !== null;
  const note = isCollection ? topic.description[language] : '';

  return (
    <li
      className={classes(
        `
          relative flex min-w-0 flex-col gap-3 rounded-2xl border p-4
          backdrop-blur-md select-none
        `,
        `
          transition-[border-color,background-color,translate,box-shadow]
          duration-150 ease-out
        `,
        checked
          ? `
            border-accent bg-[rgb(23_42_62/0.85)]
            shadow-[0_0_24px_-12px_var(--color-accent)]
          `
          : 'border-line bg-panel/85',
        disabled
          ? 'opacity-50'
          : `
            hover:border-accent/60
            lg:hover:-translate-y-0.5
            motion-reduce:hover:translate-y-0
          `,
        !disabled && !checked ? `hover:bg-[rgb(22_38_57/0.85)]` : '',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="relative mt-px size-5 flex-none">
          <input
            id={checkboxId}
            type="checkbox"
            checked={checked}
            disabled={disabled}
            onChange={onToggle}
            aria-describedby={isCollection ? undefined : quizStateId}
            className="
              peer block size-5 appearance-none rounded-md border-[1.5px]
              border-control bg-surface
              checked:border-accent-strong checked:bg-accent-strong
              disabled:opacity-40
            "
          />
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="
              pointer-events-none absolute inset-0 hidden size-5 text-white
              peer-checked:block
            "
          >
            <path d="m6.5 12.5 3.5 3.5 7.5-8" />
          </svg>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h3 className="text-base leading-5.5 font-semibold wrap-anywhere">
            <label
              htmlFor={checkboxId}
              className={classes(
                'after:absolute after:inset-0 after:z-10 after:rounded-2xl',
                disabled ? 'after:cursor-not-allowed' : 'after:cursor-pointer',
              )}
            >
              {topic.name[language]}
            </label>
          </h3>
          <div
            className="
              flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-muted
            "
          >
            <span>
              {t('dashboard.topic.questions', { count: questionCount })}
            </span>
            {!isCollection && (
              <span
                id={quizStateId}
                className={classes(
                  'rounded-md px-2 py-0.5 font-medium',
                  quizEnabled
                    ? 'bg-success-surface text-success'
                    : 'bg-field text-muted',
                )}
              >
                {t(
                  quizEnabled
                    ? 'dashboard.topic.quizReady'
                    : 'dashboard.topic.quizInDevelopment',
                )}
              </span>
            )}
          </div>
        </div>
        {readinessPercent !== undefined && (
          <ReadinessRing percent={readinessPercent} />
        )}
      </div>
      {reviewedCount !== undefined && (
        <div
          className="
            mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1
            border-t border-line-subtle pt-2.5 text-xs text-muted
          "
        >
          <p>
            {t('dashboard.topic.reviewed', {
              reviewed: reviewedCount,
              total: questionCount,
            })}
          </p>
          {note && <span>{note}</span>}
        </div>
      )}
    </li>
  );
}
