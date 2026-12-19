import { useI18n } from '../hooks/useI18n.ts';
import { classes } from '../lib/classes.ts';
import { generatedSource, sourceName } from '../lib/source.ts';

interface SourceLinkProps {
  source: string | null;
  className?: string;
}

export function SourceLink({ source, className }: SourceLinkProps) {
  const { t } = useI18n();

  return (
    <p className={classes('text-sm text-muted', className)}>
      <span className="font-medium">{t('source.label')}: </span>
      {source === null || source === generatedSource ? (
        t('source.generated')
      ) : (
        <a
          href={source}
          target="_blank"
          rel="noopener noreferrer"
          title={source}
          onClick={(event) => event.stopPropagation()}
          className="
            relative z-10 break-all text-accent
            hover:underline
          "
        >
          {sourceName(source)}
          <span className="sr-only"> {t('source.newTab')}</span>
        </a>
      )}
    </p>
  );
}
