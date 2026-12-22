import { useEffect } from 'react';
import { useI18n } from '../../hooks/useI18n.ts';

interface AddedToastProps {
  title: string;
  detail?: string;
  onClose: () => void;
}

export function AddedToast({ title, detail, onClose }: AddedToastProps) {
  const { t } = useI18n();

  useEffect(() => {
    const timer = window.setTimeout(onClose, 4000);
    return () => window.clearTimeout(timer);
  }, [onClose]);

  return (
    <div
      role="status"
      className="
        fixed right-4 bottom-4 z-50 flex w-72 items-start gap-3 rounded-xl
        border border-success-line bg-success-surface px-4 py-3
        max-[600px]:right-3 max-[600px]:left-3 max-[600px]:w-auto
        max-[600px]:items-center
      "
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="size-5 flex-none fill-none stroke-success stroke-2"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="m8.5 12 2.5 2.5 4.5-5" />
      </svg>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-ink">{title}</p>
        {detail && <p className="mt-0.5 text-sm text-muted">{detail}</p>}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={t('toast.close')}
        className="
          flex-none cursor-pointer text-muted
          hover:text-ink
        "
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>
  );
}
