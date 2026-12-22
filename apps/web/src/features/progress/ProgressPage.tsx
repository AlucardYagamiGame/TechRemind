import { useEffect, useState } from 'react';
import type { Activity } from '../../../../api/src/progress/service.ts';
import { fetchActivity } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { AppFooter } from '../../components/AppFooter.tsx';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { classes } from '../../lib/classes.ts';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';
import { ActivityGraph } from './ActivityGraph.tsx';
import type { ActivityDay } from './activityTypes.ts';
import { TodayCard } from './TodayCard.tsx';
import { TopicsTable } from './TopicsTable.tsx';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; activity: Activity };

const DAY_MS = 24 * 60 * 60 * 1000;

function yearOfDays(activity: Activity): ActivityDay[] {
  const counts = new Map(activity.days.map((day) => [day.date, day.count]));
  const now = Date.now();
  return Array.from({ length: 365 }, (_, index) => {
    const key = new Date(now - (364 - index) * DAY_MS)
      .toISOString()
      .slice(0, 10);
    const [year = 0, month = 1, day = 1] = key.split('-').map(Number);
    return {
      date: new Date(year, month - 1, day),
      count: counts.get(key) ?? 0,
    };
  });
}

export interface PractiseTopic {
  slug: string;
  name: { uk: string; en: string };
  total: number;
}

export function ProgressPage({
  onPractise,
}: {
  onPractise: (topic: PractiseTopic) => void;
}) {
  const { t, language } = useI18n();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchActivity(controller.signal)
      .then((activity) => {
        if (!controller.signal.aborted) setState({ status: 'ready', activity });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  const activity = state.status === 'ready' ? state.activity : undefined;
  const topics = (activity?.topics ?? []).map((topic) => ({
    ...topic,
    name: topic.name[language],
  }));
  const practise = (slug: string) => {
    const topic = activity?.topics.find((item) => item.slug === slug);
    if (topic) onPractise(topic);
  };

  return (
    <>
      <main
        className={classes(
          `
            w-full flex-1 px-4 pt-5 pb-8
            min-[600px]:px-6 min-[600px]:pt-7
            min-[1024px]:px-8
            fit-screen:flex fit-screen:min-h-0 fit-screen:flex-col
          `,
          pageColumnClass,
        )}
      >
        <div
          className="
            flex max-w-180 flex-col gap-5
            min-[1024px]:max-w-none
            fit-screen:min-h-0 fit-screen:flex-1
          "
        >
          <h1 className="text-3xl font-bold tracking-[-0.015em]">
            {t('progress.title')}
          </h1>

          {state.status === 'loading' && (
            <p role="status" className="text-muted">
              {t('progress.loading')}
            </p>
          )}

          {state.status === 'error' && (
            <div className="flex flex-col items-start gap-3">
              <Alert tone="error">{t('progress.error')}</Alert>
              <Button variant="danger" onClick={retry}>
                {t('progress.retry')}
              </Button>
            </div>
          )}

          {activity && (
            <div
              className="
                flex flex-col gap-5
                fit-screen:-mr-8 fit-screen:min-h-0 fit-screen:overflow-y-auto
                fit-screen:overscroll-contain fit-screen:py-0.5 fit-screen:pr-8
                fit-screen:pl-0.5
                fit-screen:[scrollbar-color:var(--color-line)_transparent]
                fit-screen:[scrollbar-width:thin]
              "
            >
              <ActivityGraph days={yearOfDays(activity)} />
              {topics.length === 0 ? (
                <p className="text-muted">{t('progress.empty')}</p>
              ) : (
                <>
                  <TodayCard
                    topics={topics}
                    practisedToday={activity.practisedToday}
                    onPractise={practise}
                  />
                  <TopicsTable topics={topics} onPractise={practise} />
                </>
              )}
            </div>
          )}
        </div>
      </main>
      <AppFooter />
    </>
  );
}
