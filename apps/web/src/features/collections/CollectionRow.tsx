import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import type { CollectionSummaryDto } from '../../../../api/src/collections/service.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { TextField } from '../../components/TextField.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import type { Failure } from './useCollections.ts';

interface CollectionRowProps {
  collection: CollectionSummaryDto;
  onRename: (title: string) => Promise<Failure>;
  onDelete: () => Promise<Failure>;
}

type Mode = 'view' | 'rename' | 'delete';

export function CollectionRow({
  collection,
  onRename,
  onDelete,
}: CollectionRowProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>('view');
  const [title, setTitle] = useState(collection.title);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);

  function open(next: Mode) {
    setTitle(collection.title);
    setFailure(null);
    setMode(next);
  }

  async function run(action: () => Promise<Failure>) {
    setBusy(true);
    const result = await action();
    setBusy(false);
    setFailure(result);
    return result;
  }

  async function submitRename(event: FormEvent) {
    event.preventDefault();
    if ((await run(() => onRename(title.trim()))) === null) setMode('view');
  }

  return (
    <li
      className="
        flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4
      "
    >
      {mode === 'rename' ? (
        <form onSubmit={submitRename} className="flex flex-col gap-3">
          <TextField
            label={t('collections.renameLabel', { title: collection.title })}
            value={title}
            maxLength={100}
            autoFocus
            onChange={(event) => setTitle(event.target.value)}
          />
          <div className="flex gap-2">
            <Button
              type="submit"
              disabled={busy || title.trim() === ''}
              className="min-h-11"
            >
              {t('collections.save')}
            </Button>
            <Button variant="secondary" onClick={() => open('view')}>
              {t('collections.cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-[17px] font-semibold">
              <Link
                to={`/collections/${collection.id}`}
                className="hover:underline"
              >
                {collection.title}
              </Link>
            </h2>
            <p className="text-sm text-muted">
              {t('collections.questions', { count: collection.questionCount })}
              {' · '}
              {t('collections.translated', {
                uk: collection.translated.uk,
                en: collection.translated.en,
              })}
            </p>
          </div>
          {mode === 'view' && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => open('rename')}>
                {t('collections.rename')}
              </Button>
              <Button variant="danger" onClick={() => open('delete')}>
                {t('collections.delete')}
              </Button>
            </div>
          )}
        </div>
      )}

      {mode === 'delete' && (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            {t('collections.deleteConfirm', { title: collection.title })}
          </p>
          <div className="flex gap-2">
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => void run(onDelete)}
            >
              {t('collections.deleteYes')}
            </Button>
            <Button variant="secondary" onClick={() => open('view')}>
              {t('collections.cancel')}
            </Button>
          </div>
        </div>
      )}

      {failure && <Alert tone="error">{t(errorKey(failure))}</Alert>}
    </li>
  );
}
