import { useEffect, useId, useRef } from 'react';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import type { Failure } from './useCollections.ts';

interface DeleteQuestionsDialogProps {
  count: number;
  busy: boolean;
  failure: Failure;
  onConfirm: () => void;
  onClose: () => void;
}

export function DeleteQuestionsDialog({
  count,
  busy,
  failure,
  onConfirm,
  onClose,
}: DeleteQuestionsDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();
  const open = count > 0;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={textId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className="
        m-auto w-[calc(100%-2rem)] max-w-sm rounded-card border border-line
        bg-panel p-6 text-left text-ink
        shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)]
        backdrop:bg-black/70 backdrop:backdrop-blur-sm
      "
    >
      <div className="flex flex-col gap-4">
        <h2 id={titleId} className="text-xl font-bold">
          {t('editor.deleteTitle')}
        </h2>
        <p id={textId} className="text-sm text-muted">
          {t('editor.deleteCount', { count })}
        </p>
        {failure && <Alert tone="error">{t(errorKey(failure))}</Alert>}
        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {t('editor.cancel')}
          </Button>
          <Button
            variant="destructive"
            className="rounded-full!"
            disabled={busy}
            onClick={onConfirm}
          >
            {t('editor.deleteYes')}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
