import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { cardClass } from './cardClass.ts';
import { readiness } from './readiness.ts';
import type { TopicProgress } from './activityTypes.ts';

interface TodayCardProps {
  topics: TopicProgress[];
  practisedToday: boolean;
  onPractise: (slug: string) => void;
}

export function TodayCard({
  topics,
  practisedToday,
  onPractise,
}: TodayCardProps) {
  const { t } = useI18n();
  const fading = topics.filter((topic) => topic.fadesToday > 0);
  const known = topics.reduce((sum, topic) => sum + topic.known, 0);
  const total = topics.reduce((sum, topic) => sum + topic.total, 0);
  const lost = topics.reduce((sum, topic) => sum + topic.fadesNext7, 0);

  return (
    <section
      className={`
        flex flex-col gap-3.5
        ${cardClass}
      `}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{t('progress.today')}</h2>
        <p className="text-sm text-muted">
          {t('progress.forecast', {
            now: String(readiness(known, total)),
            later: String(readiness(known - lost, total)),
          })}
        </p>
        {!practisedToday && (
          <p className="text-sm text-muted">{t('progress.notPractised')}</p>
        )}
      </div>
      {fading.length === 0 && (
        <p className="text-sm text-muted">{t('progress.nothingFades')}</p>
      )}
      {fading.map((topic) => (
        <div
          key={topic.name}
          className="
            flex flex-wrap items-center justify-between gap-3 border-t
            border-line pt-3.5
          "
        >
          <div className="flex min-w-0 flex-col gap-1">
            <span className="font-medium wrap-break-word">{topic.name}</span>
            <span className="text-sm text-muted">
              {t('progress.fadesToday', { count: String(topic.fadesToday) })}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3.5">
            <Button
              variant="accentOutline"
              className="min-h-10 text-sm"
              onClick={() => onPractise(topic.slug)}
            >
              {t('progress.practiseTopic', { topic: topic.name })}
            </Button>
          </div>
        </div>
      ))}
    </section>
  );
}
