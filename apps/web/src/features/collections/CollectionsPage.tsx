import { Alert } from '../../components/Alert.tsx';
import { AppFooter } from '../../components/AppFooter.tsx';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { classes } from '../../lib/classes.ts';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';
import { useCollections } from './useCollections.ts';

export function CollectionsPage() {
  const { t } = useI18n();
  const { state, retry } = useCollections();
  const collections = state.status === 'ready' ? state.collections : [];

  return (
    <>
      <main
        className={classes(
          `
            w-full flex-1 px-4 pt-5 pb-8
            min-[600px]:px-6 min-[600px]:pt-7
            min-[1024px]:px-8
          `,
          pageColumnClass,
        )}
      >
        <div
          className="
            flex max-w-180 flex-col gap-5
            min-[1024px]:max-w-none
          "
        >
          <div className="flex flex-col gap-1.5">
            <h1 className="text-3xl font-bold tracking-[-0.015em]">
              {t('collections.title')}
            </h1>
            <p className="text-[15px] text-muted">
              {t('collections.subtitle')}
            </p>
          </div>

          {state.status === 'loading' && (
            <p role="status" className="text-muted">
              {t('collections.loading')}
            </p>
          )}

          {state.status === 'error' && (
            <div className="flex flex-col items-start gap-3">
              <Alert tone="error">{t('collections.error')}</Alert>
              <Button variant="danger" onClick={retry}>
                {t('collections.retry')}
              </Button>
            </div>
          )}

          {state.status === 'ready' && collections.length === 0 && (
            <div
              className="
                flex flex-col items-start gap-2 rounded-2xl border border-dashed
                border-line p-6
              "
            >
              <span className="text-[17px] font-semibold">
                {t('collections.empty')}
              </span>
              <p className="text-sm text-muted">{t('collections.emptyText')}</p>
            </div>
          )}

          {collections.length > 0 && (
            <ul className="flex flex-col gap-3">
              {collections.map((collection) => (
                <li
                  key={collection.id}
                  className="
                    flex flex-col gap-1 rounded-2xl border border-line
                    bg-surface p-4
                  "
                >
                  <h2 className="text-[17px] font-semibold">
                    {collection.title}
                  </h2>
                  <p className="text-sm text-muted">
                    {t('collections.questions', {
                      count: collection.questionCount,
                    })}
                    {' · '}
                    {t('collections.translated', {
                      uk: collection.translated.uk,
                      en: collection.translated.en,
                    })}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
      <AppFooter />
    </>
  );
}
