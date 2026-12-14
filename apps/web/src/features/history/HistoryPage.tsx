import { Link } from 'react-router';
import { Alert } from '../../components/Alert.tsx';
import { AppFooter } from '../../components/AppFooter.tsx';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { HistoryItem } from './HistoryItem.tsx';
import { useHistory } from './useHistory.ts';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';
import { classes } from '../../lib/classes.ts';

export function HistoryPage() {
  const { t } = useI18n();
  const { state, retry, remove, deleting, deleteFailed } = useHistory();
  const sessions = state.status === 'ready' ? state.sessions : [];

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
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <h1 className="text-3xl font-bold tracking-[-0.015em]">
                {t('history.title')}
              </h1>
              <p className="text-[15px] text-muted">{t('history.subtitle')}</p>
            </div>
            {sessions.length > 0 && (
              <button
                type="button"
                disabled={deleting}
                onClick={() => remove()}
                className="
                  min-h-10 cursor-pointer rounded-[10px] border border-line
                  bg-surface px-4 text-sm font-medium
                  disabled:cursor-wait disabled:opacity-50
                "
              >
                {t('history.clear')}
              </button>
            )}
          </div>

          {deleteFailed && (
            <Alert tone="error">{t('history.deleteError')}</Alert>
          )}

          {state.status === 'loading' && (
            <p role="status" className="text-muted">
              {t('history.loading')}
            </p>
          )}

          {state.status === 'error' && (
            <div className="flex flex-col items-start gap-3">
              <Alert tone="error">{t('history.error')}</Alert>
              <Button variant="danger" onClick={retry}>
                {t('history.retry')}
              </Button>
            </div>
          )}

          {state.status === 'ready' && sessions.length === 0 && (
            <div
              className="
                flex flex-col items-start gap-2 rounded-2xl border border-dashed
                border-line p-6
              "
            >
              <span className="text-[17px] font-semibold">
                {t('history.empty')}
              </span>
              <p className="text-sm text-muted">{t('history.emptyText')}</p>
              <Link to="/" className="text-sm font-semibold text-accent">
                {t('history.start')}
              </Link>
            </div>
          )}

          {sessions.length > 0 && (
            <div
              className="
                flex flex-col gap-5
                fit-screen:-mr-8 fit-screen:min-h-0 fit-screen:overflow-y-auto
                fit-screen:py-0.5 fit-screen:pr-8 fit-screen:pl-0.5
                fit-screen:[scrollbar-color:var(--color-line)_transparent]
                fit-screen:[scrollbar-width:thin]
              "
            >
              {sessions.map((session) => (
                <HistoryItem
                  key={session.id}
                  session={session}
                  disabled={deleting}
                  onDelete={() => remove(session.id)}
                />
              ))}
            </div>
          )}
        </div>
      </main>
      <AppFooter />
    </>
  );
}
