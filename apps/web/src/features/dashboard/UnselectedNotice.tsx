import { CloseIcon, InfoIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { classes } from '../../lib/classes.ts';

export function UnselectedNotice({
  names,
  onDismiss,
}: {
  names: string[];
  onDismiss: () => void;
}) {
  const { t } = useI18n();
  const quoted = names
    .map((name) => t('dashboard.mode.quotedName', { name }))
    .join(', ');

  return (
    <div
      className={classes(
        'flex items-center gap-2.5 rounded-[10px] border border-line',
        'bg-surface py-2 pr-2 pl-3.5',
      )}
    >
      <InfoIcon className="size-4 flex-none text-accent" />
      <p role="status" className="flex-1 text-[13px] leading-5">
        {t(
          names.length === 1
            ? 'dashboard.mode.unselectedOne'
            : 'dashboard.mode.unselectedMany',
          { names: quoted },
        )}
      </p>
      <button
        type="button"
        aria-label={t('dashboard.mode.dismiss')}
        onClick={onDismiss}
        className={classes(
          'flex size-8 flex-none cursor-pointer items-center justify-center',
          'rounded-md text-muted',
        )}
      >
        <CloseIcon className="size-3.5" />
      </button>
    </div>
  );
}
