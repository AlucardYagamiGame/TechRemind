import { CloseIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';

interface FinishButtonProps {
  compact: boolean;
  onClick: () => void;
}

export function FinishButton({ compact, onClick }: FinishButtonProps) {
  const { t } = useI18n();

  if (!compact) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="
          h-14 min-w-40 cursor-pointer rounded-[10px] border border-line
          bg-surface px-8 text-lg font-semibold
        "
      >
        {t('session.finish')}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t('session.finish')}
      className="
        flex size-12 cursor-pointer items-center justify-center rounded-[10px]
        border border-line bg-surface
      "
    >
      <CloseIcon aria-hidden="true" className="size-5" />
    </button>
  );
}
