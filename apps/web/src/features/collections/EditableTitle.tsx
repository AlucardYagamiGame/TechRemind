import { useState, type FormEvent } from 'react';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import { TitleField } from './TitleField.tsx';
import type { Failure } from './useCollections.ts';

interface EditableTitleProps {
  title: string;
  onRename: (title: string) => Promise<Failure>;
}

export function EditableTitle({ title, onRename }: EditableTitleProps) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);

  function start() {
    setValue(title);
    setFailure(null);
    setEditing(true);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    const result = await onRename(value.trim());
    setBusy(false);
    setFailure(result);
    if (result === null) setEditing(false);
  }

  if (!editing)
    return (
      <h1 className="text-3xl font-bold tracking-[-0.015em] wrap-anywhere">
        <button
          type="button"
          title={t('collections.rename')}
          onClick={start}
          className="
            cursor-text text-left
            hover:underline
          "
        >
          {title}
        </button>
      </h1>
    );

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <TitleField
            label={t('collections.renameLabel', { title })}
            value={value}
            autoFocus
            onKeyDown={(event) => {
              if (event.key === 'Escape') setEditing(false);
            }}
            onChange={setValue}
          />
        </div>
        <Button
          type="submit"
          disabled={busy || value.trim() === ''}
          className="min-w-32 flex-none"
        >
          {t('collections.save')}
        </Button>
        <Button
          variant="secondary"
          onClick={() => setEditing(false)}
          className="min-w-32 flex-none"
        >
          {t('collections.cancel')}
        </Button>
      </div>
      {failure && <Alert tone="error">{t(errorKey(failure))}</Alert>}
    </form>
  );
}
