import { useId } from 'react';
import type { TopicSummary } from '../../../../api/src/topics/service.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import type { SuggestedTopic } from './suggestedTopics.ts';
import { classes } from '../../lib/classes.ts';

const ringLength = 2 * Math.PI * 7.5;

interface SuggestedTopicsProps {
  topics: SuggestedTopic[];
  selected: string[];
  isDisabled: (topic: TopicSummary) => boolean;
  onToggle: (slug: string) => void;
}

export function SuggestedTopics({
  topics,
  selected,
  isDisabled,
  onToggle,
}: SuggestedTopicsProps) {
  const { t, language } = useI18n();
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-wrap items-center gap-2"
    >
      <h2 id={titleId} className="mr-1 text-[13px] font-semibold text-muted">
        {t('dashboard.suggested.title')}
      </h2>
      {topics.map((topic) => {
        const on = selected.includes(topic.slug);
        const percent = topic.readinessPercent;
        return (
          <button
            key={topic.slug}
            type="button"
            aria-pressed={on}
            disabled={isDisabled(topic)}
            title={t(
              on ? 'dashboard.suggested.remove' : 'dashboard.suggested.add',
            )}
            onClick={() => onToggle(topic.slug)}
            className={classes(
              `
                inline-flex min-h-8 max-w-full cursor-pointer items-center
                gap-1.5 rounded-full border pr-2.5 pl-1.5 text-[13px]
                font-medium
                disabled:cursor-not-allowed disabled:opacity-50
              `,
              on ? 'border-accent bg-selected' : 'border-line bg-surface',
            )}
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              strokeWidth="2.5"
              aria-hidden="true"
              className="size-5 flex-none"
            >
              <circle cx="10" cy="10" r="7.5" className="stroke-raised" />
              {percent > 0 && (
                <circle
                  cx="10"
                  cy="10"
                  r="7.5"
                  className="stroke-accent"
                  strokeLinecap="round"
                  strokeDasharray={`${(percent / 100) * ringLength} ${ringLength}`}
                  transform="rotate(-90 10 10)"
                />
              )}
            </svg>
            <span className="truncate">{topic.name[language]}</span>{' '}
            <span aria-hidden="true" className="text-muted">
              {percent}%
            </span>
            <span className="sr-only">
              {t('dashboard.topic.readiness', { percent })}
            </span>
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className={`
                size-3.5 flex-none
                ${on ? 'text-accent' : 'text-muted'}
              `}
            >
              <path d={on ? 'm5 12.5 4.5 4.5L19 7.5' : 'M12 5v14M5 12h14'} />
            </svg>
          </button>
        );
      })}
    </section>
  );
}
