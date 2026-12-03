import { useI18n } from '../hooks/useI18n.ts';
import { classes } from '../lib/classes.ts';

export function AppFooter() {
  const { t } = useI18n();

  return (
    <footer
      className={classes(
        'flex justify-between gap-4 border-t border-line-subtle p-4',
        'text-xs text-muted',
      )}
    >
      <span>{t('app.name')}</span>
      <span>{t('app.footerYear', { year: new Date().getFullYear() })}</span>
    </footer>
  );
}
