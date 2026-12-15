import { useEffect, useId, useState } from 'react';
import type { AdminStats } from '../../../../api/src/admin/service.ts';
import { fetchAdminStats } from '../../api.ts';
import { Alert } from '../../components/Alert.tsx';
import { AppFooter } from '../../components/AppFooter.tsx';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';
import { classes } from '../../lib/classes.ts';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; stats: AdminStats };

const cardClass = 'rounded-2xl border border-line bg-surface px-6 py-5';

const columns = 'border-b border-line py-2 text-xs font-semibold text-muted';

export function AnalyticsPage() {
  const { t, language } = useI18n();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const titleId = useId();

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminStats(controller.signal)
      .then((stats) => {
        if (!controller.signal.aborted) setState({ status: 'ready', stats });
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

  const topics = state.status === 'ready' ? state.stats.topics : [];
  const most = Math.max(1, ...topics.map((topic) => topic.userCount));

  return (
    <>
      <main
        className={classes(
          `
            flex w-full flex-1 flex-col gap-5 px-4 pt-5 pb-8
            min-[600px]:px-6 min-[600px]:pt-7
            min-[1024px]:px-8
            fit-screen:min-h-0
          `,
          pageColumnClass,
        )}
      >
        <h1 id={titleId} className="text-3xl font-bold tracking-[-0.015em]">
          {t('analytics.title')}
        </h1>

        {state.status === 'loading' && (
          <p role="status" className="text-muted">
            {t('analytics.loading')}
          </p>
        )}

        {state.status === 'error' && (
          <div className="flex flex-col items-start gap-3">
            <Alert tone="error">{t('analytics.error')}</Alert>
            <Button variant="danger" onClick={retry}>
              {t('analytics.retry')}
            </Button>
          </div>
        )}

        {state.status === 'ready' && (
          <section
            aria-labelledby={titleId}
            tabIndex={0}
            className="
              flex flex-col gap-5
              fit-screen:-mr-8 fit-screen:min-h-0 fit-screen:overflow-y-auto
              fit-screen:py-0.5 fit-screen:pr-8 fit-screen:pl-0.5
              fit-screen:[scrollbar-color:var(--color-line)_transparent]
              fit-screen:[scrollbar-width:thin]
            "
          >
            <section
              className={`
                ${cardClass}
                flex max-w-md items-center justify-between gap-6
              `}
            >
              <div className="flex min-w-0 flex-col gap-1">
                <h2 className="text-lg font-bold">{t('analytics.total')}</h2>
                <p className="text-xs text-muted">{t('analytics.totalHint')}</p>
              </div>
              <p className="flex-none text-5xl font-bold text-accent">
                {state.stats.totalUsers}
              </p>
            </section>

            <section
              className={`
                ${cardClass}
                flex flex-col gap-3.5
              `}
            >
              <div className="flex flex-col gap-1">
                <h2 className="text-xl font-semibold">
                  {t('analytics.popularity')}
                </h2>
                <p className="text-sm text-muted">
                  {t('analytics.popularityHint')}
                </p>
              </div>
              {topics.length === 0 ? (
                <p className="text-sm text-muted">{t('analytics.empty')}</p>
              ) : (
                <table className="w-full border-collapse text-sm">
                  <thead>
                    <tr>
                      <th
                        scope="col"
                        className={`
                          ${columns}
                          text-left
                        `}
                      >
                        {t('analytics.topic')}
                      </th>
                      <th
                        scope="col"
                        className={`
                          ${columns}
                          w-24 text-right
                        `}
                      >
                        {t('analytics.users')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {topics.map((topic) => (
                      <tr key={topic.slug} className="border-b border-line">
                        <td className="py-2.5 pr-3">
                          <div className="flex flex-col gap-1.5">
                            <span className="font-medium wrap-break-word">
                              {topic.name[language]}
                            </span>
                            <div
                              aria-hidden="true"
                              className="
                                h-1.5 overflow-hidden rounded-full bg-field
                              "
                            >
                              <div
                                className="h-full rounded-full bg-accent"
                                style={{
                                  width: `${(topic.userCount / most) * 100}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="text-right font-semibold">
                          {topic.userCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </section>
        )}
      </main>
      <AppFooter />
    </>
  );
}
