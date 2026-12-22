import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { cardClass } from './cardClass.ts';
import { readiness } from './readiness.ts';
import type { TopicProgress } from './activityTypes.ts';

const columns = 'border-b border-line py-2 text-xs font-semibold text-muted';

interface TopicsTableProps {
  topics: TopicProgress[];
  onPractise: (slug: string) => void;
}

export function TopicsTable({ topics, onPractise }: TopicsTableProps) {
  const { t } = useI18n();
  const rows = topics
    .map((topic) => {
      const now = readiness(topic.known, topic.total);
      const after = readiness(topic.known - topic.fadesNext7, topic.total);
      return { topic, now, after };
    })
    .sort((a, b) => a.now - b.now);

  return (
    <section
      className={`
        flex flex-col gap-3.5
        ${cardClass}
      `}
    >
      <h2 className="text-xl font-semibold">{t('progress.topics')}</h2>
      <div className="relative overflow-x-auto overscroll-x-contain">
        <table className="w-full min-w-150 border-collapse text-sm">
          <thead className="sr-only">
            <tr>
              <th
                scope="col"
                className={`
                  ${columns}
                  pr-3 text-left
                `}
              >
                <span className="sr-only">{t('progress.topic')}</span>
              </th>
              <th
                scope="col"
                className={`
                  ${columns}
                  pr-3 text-left
                `}
              >
                <span className="sr-only">{t('progress.readiness')}</span>
              </th>
              <th
                scope="col"
                className={`
                  ${columns}
                  pr-3 text-left
                `}
              >
                {t('progress.next7')}
              </th>
              <th
                scope="col"
                className={`
                  ${columns}
                  pr-3 text-left
                `}
              >
                {t('progress.lastPractised')}
              </th>
              <th scope="col" className={columns}>
                <span className="sr-only">{t('progress.practise')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ topic, now, after }) => (
              <tr key={topic.name} className="border-b border-line">
                <td className="py-2.5 pr-3 font-medium">{topic.name}</td>
                <td className="py-2.5 pr-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      aria-hidden="true"
                      className="
                        relative h-1.5 w-28 overflow-hidden rounded-full
                        bg-field
                      "
                    >
                      <span
                        className="absolute inset-y-0 left-0 bg-accent"
                        style={{ width: `${after}%` }}
                      />
                      <span
                        className="absolute inset-y-0 bg-accent-strong"
                        style={{ left: `${after}%`, width: `${now - after}%` }}
                      />
                    </div>
                    <span>{now}%</span>
                  </div>
                </td>
                <td className="py-2.5 pr-3">
                  {topic.fadesNext7 > 0 ? (
                    <span>
                      <span className="text-muted">{now}% →</span>{' '}
                      <span className="text-blue-400">{after}%</span>
                    </span>
                  ) : (
                    <span className="text-muted">{t('progress.stable')}</span>
                  )}
                </td>
                <td className="py-2.5 pr-3 text-muted">
                  {t('progress.daysAgo', {
                    count: String(topic.practisedDaysAgo),
                  })}
                </td>
                <td className="py-2.5 text-right">
                  <Button
                    variant="accentOutline"
                    className="min-h-10 text-sm"
                    onClick={() => onPractise(topic.slug)}
                  >
                    {t('progress.practise')}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
