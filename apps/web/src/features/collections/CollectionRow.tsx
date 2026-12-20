import { useState, type SubmitEvent } from 'react';
import { Link } from 'react-router';
import type { CollectionSummaryDto } from '../../../../api/src/collections/service.ts';
import type { TranslateResult } from '../../../../api/src/collections/translation-service.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { PlusIcon, TrashCanIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import { classes } from '../../lib/classes.ts';
import { deleteIconButtonClass } from '../../lib/iconButtonClass.ts';
import { TitleField } from './TitleField.tsx';
import type { Failure } from './useCollections.ts';

interface CollectionRowProps {
  collection: CollectionSummaryDto;
  onRename: (title: string) => Promise<Failure>;
  onDelete: () => Promise<Failure>;
  onTranslate: () => Promise<{
    result: TranslateResult | null;
    failure: Failure;
  }>;
}

type Mode = 'view' | 'rename' | 'delete';

export function CollectionRow({
  collection,
  onRename,
  onDelete,
  onTranslate,
}: CollectionRowProps) {
  const { t, language } = useI18n();
  const [mode, setMode] = useState<Mode>('view');
  const [title, setTitle] = useState(collection.title);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);
  const [translating, setTranslating] = useState(false);
  const [translation, setTranslation] = useState<TranslateResult | null>(null);
  const partial =
    collection.translated.uk < collection.questionCount ||
    collection.translated.en < collection.questionCount;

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

  async function translate() {
    setTranslating(true);
    setFailure(null);
    setTranslation(null);
    const { result, failure: problem } = await onTranslate();
    setTranslating(false);
    setTranslation(result);
    setFailure(problem);
  }

  const duplicates = translation?.duplicates ?? [];
  const duplicateList = [
    duplicates
      .slice(0, 5)
      .map((item) => `“${item.prompt}”`)
      .join(', '),
    duplicates.length > 5
      ? t('collections.translation.more', { count: duplicates.length - 5 })
      : '',
  ]
    .filter(Boolean)
    .join(' ');

  async function submitRename(event: SubmitEvent) {
    event.preventDefault();
    if ((await run(() => onRename(title.trim()))) === null) setMode('view');
  }

  const created = new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(collection.createdAt));
  const stats = `${t('collections.questions', { count: collection.questionCount })} · ${t('collections.translated', { uk: collection.translated.uk, en: collection.translated.en })}`;

  return (
    <li
      className="
        relative flex flex-col gap-3 rounded-2xl border border-line bg-surface
        p-5
        hover:border-accent
      "
    >
      {mode === 'rename' ? (
        <form onSubmit={submitRename} className="flex flex-col gap-3">
          <TitleField
            label={t('collections.renameLabel', { title: collection.title })}
            value={title}
            autoFocus
            onChange={setTitle}
          />
          <div
            className="
              grid grid-cols-[9rem_9rem] justify-between gap-2
              max-[600px]:grid-cols-2
            "
          >
            <Button variant="cancel" onClick={() => open('view')}>
              {t('collections.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={busy || title.trim() === ''}
              className="min-h-11"
            >
              {t('collections.save')}
            </Button>
          </div>
        </form>
      ) : mode === 'delete' ? (
        <div
          className="
            grid grid-cols-[minmax(0,1fr)_auto] gap-x-3
            max-[599px]:grid-cols-1
          "
        >
          <h2 className="col-span-full text-[17px] font-semibold wrap-anywhere">
            {collection.title}
          </h2>
          <p className="col-start-1 mt-4 text-sm text-muted">{stats}</p>
          <p className="col-start-1 mt-3 text-sm">
            {t('collections.deleteConfirm')}
          </p>
          <div
            className="
              col-start-2 row-span-2 row-start-2 grid w-72 grid-cols-2 gap-2
              self-end
              max-[599px]:col-start-1 max-[599px]:row-span-1
              max-[599px]:row-start-auto max-[599px]:mt-3 max-[599px]:w-full
            "
          >
            <Button
              variant="secondary"
              className="min-h-11"
              onClick={() => open('view')}
            >
              {t('collections.cancel')}
            </Button>
            <Button
              variant="destructive"
              className="rounded-full!"
              disabled={busy}
              onClick={() => void run(onDelete)}
            >
              {t('collections.deleteYes')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <Link
            to={`/collections/${collection.id}`}
            aria-label={collection.title}
            className="absolute inset-0 rounded-2xl"
          />
          <div className="flex min-w-0 flex-1 basis-48 flex-col gap-3">
            <h2 className="text-[17px] font-semibold">
              <button
                type="button"
                aria-label={t('collections.rename')}
                onClick={() => open('rename')}
                className="
                  relative z-10 block max-w-full cursor-text text-left
                  wrap-anywhere
                  hover:underline
                "
              >
                {collection.title}
              </button>
            </h2>
            <p className="text-sm text-muted">
              {stats}
              <span className="max-[600px]:hidden"> · </span>
              <span className="max-[600px]:block">
                {t('collections.created', { date: created })}
              </span>
            </p>
          </div>
          <div
            className="
              relative z-10 flex items-center gap-1
              max-[600px]:w-full
            "
          >
            {partial && (
              <button
                type="button"
                disabled={translating}
                onClick={() => void translate()}
                className="
                  flex min-h-10 cursor-pointer items-center gap-2 rounded-full
                  px-3.5 text-sm font-medium text-muted transition-colors
                  duration-200 ease-out
                  hover:bg-success/10 hover:text-success
                  max-[600px]:bg-success/10 max-[600px]:text-success
                "
              >
                <PlusIcon className="size-5" />
                {t(
                  translating
                    ? 'collections.translation.working'
                    : 'collections.addLanguage',
                )}
              </button>
            )}
            <button
              type="button"
              aria-label={t('collections.delete')}
              title={t('collections.delete')}
              onClick={() => open('delete')}
              className={classes(
                deleteIconButtonClass,
                'max-[600px]:-mr-2 max-[600px]:ml-auto',
              )}
            >
              <TrashCanIcon className="size-5.5" />
            </button>
          </div>
        </div>
      )}

      {translation && (
        <Alert tone="info">
          {t('collections.translation.done', {
            translated: translation.translated,
            skipped: translation.skipped,
          })}
        </Alert>
      )}
      {duplicates.length > 0 && (
        <Alert tone="info">
          {t('collections.translation.duplicates', {
            count: duplicates.length,
            list: duplicateList,
          })}
        </Alert>
      )}
      {failure && <Alert tone="error">{t(errorKey(failure))}</Alert>}
    </li>
  );
}
