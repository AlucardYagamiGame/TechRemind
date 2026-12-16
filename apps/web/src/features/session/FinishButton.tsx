import { useI18n } from '../../hooks/useI18n.ts';

export function FinishButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();

  return (
    <button
      type="button"
      onClick={onClick}
      className="
        h-14 min-w-40 cursor-pointer rounded-[10px] border border-line
        bg-surface px-8 text-lg font-semibold
        transition-[background-color,border-color,color,scale] duration-200
        ease-out
        hover:border-danger-strong hover:bg-danger-strong hover:text-white
        active:scale-[0.97]
      "
    >
      {t('session.finish')}
    </button>
  );
}
