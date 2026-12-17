import { useState, type FormEvent } from 'react';
import { Alert } from '../../components/Alert.tsx';
import { AppFooter } from '../../components/AppFooter.tsx';
import { Button } from '../../components/Button.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import { classes } from '../../lib/classes.ts';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';
import { CollectionRow } from './CollectionRow.tsx';
import { useCollections, type Failure } from './useCollections.ts';

export function CollectionsPage() {
  const { t } = useI18n();
  const { state, retry, create, rename, remove } = useCollections();
  const [title, setTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);
  const collections = state.status === 'ready' ? state.collections : [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setCreating(true);
    const result = await create(title.trim());
    setCreating(false);
    setFailure(result);
    if (result === null) setTitle('');
  }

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

          <form onSubmit={submit} className="flex max-w-120 flex-col gap-3">
            <TextField
              label={t('collections.name')}
              value={title}
              maxLength={100}
              onChange={(event) => setTitle(event.target.value)}
            />
            {failure && <Alert tone="error">{t(errorKey(failure))}</Alert>}
            <Button
              type="submit"
              disabled={creating || title.trim() === ''}
              className="self-start"
            >
              {t('collections.create')}
            </Button>
          </form>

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
                <CollectionRow
                  key={collection.id}
                  collection={collection}
                  onRename={(next) => rename(collection.id, next)}
                  onDelete={() => remove(collection.id)}
                />
              ))}
            </ul>
          )}
        </div>
      </main>
      <AppFooter />
    </>
  );
}
