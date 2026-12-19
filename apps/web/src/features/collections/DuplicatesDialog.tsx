import { useEffect, useId, useRef } from 'react';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';

interface DuplicatesDialogProps {
  open: boolean;
  total: number;
  fresh: number;
  onAll: () => void;
  onFresh: () => void;
  onClose: () => void;
}

export function DuplicatesDialog({
  open,
  total,
  fresh,
  onAll,
  onFresh,
  onClose,
}: DuplicatesDialogProps) {
  const { t } = useI18n();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const textId = useId();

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
        onClose();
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
          {t('import.duplicates.title')}
        </h2>
        <p id={textId} className="text-sm text-muted">
          {t('import.duplicates.text', {
            duplicates: total - fresh,
            total,
            fresh,
          })}
        </p>
        <div className="grid grid-cols-3 gap-2">
          <Button variant="cancel" onClick={onClose}>
            {t('editor.cancel')}
          </Button>
          <Button variant="secondary" onClick={onAll} className="min-h-11">
            {t('import.duplicates.yes')}
          </Button>
          <Button disabled={fresh === 0} onClick={onFresh} className="min-h-11">
            {t('import.duplicates.no')}
          </Button>
        </div>
      </div>
    </dialog>
  );
}
