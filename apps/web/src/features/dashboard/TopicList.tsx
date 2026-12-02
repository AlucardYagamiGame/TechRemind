import { useEffect, useState } from 'react';
import type { TopicSummary } from '../../../../api/src/topics/service.ts';
import { ApiError, fetchTopics } from '../../api.ts';
import { Button } from '../../components/Button.tsx';
import { AlertIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey, type ClientErrorCode } from '../../i18n/errors.ts';
import { TopicCard } from './TopicCard.tsx';

type TopicsState =
  | { status: 'loading' }
  | { status: 'ready'; topics: TopicSummary[] }
  | { status: 'error'; code: ClientErrorCode };

const grid = 'grid grid-cols-1 gap-3 @min-[520px]:grid-cols-2 @min-[520px]:gap-4 @min-[880px]:grid-cols-3';

function TopicSkeletons({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={grid}>
      {[0, 1, 2, 3, 4, 5].map((item) => (
        <div key={item} className="flex flex-col gap-2.5 rounded-[14px] border border-line bg-surface p-4">
          <div className="h-4 w-7/10 rounded-md bg-field motion-safe:animate-pulse" />
          <div className="h-3 w-9/20 rounded-md bg-field motion-safe:animate-pulse" />
        </div>
      ))}
    </div>
  );
}

export function TopicList() {
  const { t } = useI18n();
  const [state, setState] = useState<TopicsState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetchTopics(controller.signal)
      .then(({ topics }) => {
        if (!controller.signal.aborted) setState({ status: 'ready', topics });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: 'error', code: error instanceof ApiError ? error.code : 'unknown' });
      });

    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  return (
    <section aria-labelledby="topics-title" className="@container flex flex-col gap-3">
      <h2 id="topics-title" className="text-lg font-semibold">
        {t('dashboard.allTopics')}
      </h2>

      {state.status === 'loading' && <TopicSkeletons label={t('dashboard.loading')} />}

      {state.status === 'error' && (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-danger-line bg-danger-surface p-5">
          <div role="alert" className="flex items-start gap-2.5">
            <AlertIcon className="mt-px size-5 flex-none text-danger" />
            <div className="flex flex-col gap-1">
              <span className="text-[17px] font-semibold">{t('dashboard.errorTitle')}</span>
              <p className="text-sm leading-5">{t(errorKey(state.code))}</p>
            </div>
          </div>
          <Button variant="danger" onClick={retry}>
            {t('dashboard.retry')}
          </Button>
        </div>
      )}

      {state.status === 'ready' && state.topics.length === 0 && (
        <div className="flex flex-col gap-1.5 rounded-2xl border border-dashed border-line p-6">
          <span className="text-[17px] font-semibold">{t('dashboard.emptyTitle')}</span>
          <p className="text-sm leading-5 text-muted">{t('dashboard.emptyText')}</p>
        </div>
      )}

      {state.status === 'ready' && state.topics.length > 0 && (
        <ul className={grid}>
          {state.topics.map((topic) => (
            <TopicCard key={topic.slug} topic={topic} />
          ))}
        </ul>
      )}
    </section>
  );
}
