import { useI18n } from '../hooks/useI18n.ts';

export function AppFooter() {
  const { t } = useI18n();

  return (
    <footer
      className="
        flex justify-between gap-4 border-t border-line-subtle p-4 text-xs
        text-muted
        max-[1024px]:sticky max-[1024px]:bottom-0 max-[1024px]:z-20
        max-[1024px]:bg-canvas
      "
    >
      <span>{t('app.name')}</span>
      <span>{t('app.footerYear', { year: new Date().getFullYear() })}</span>
    </footer>
  );
}
