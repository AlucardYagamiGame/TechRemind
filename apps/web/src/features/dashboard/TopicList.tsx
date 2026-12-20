import { Button } from '../../components/Button.tsx';
import { AlertIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import { classes } from '../../lib/classes.ts';
import { TopicCard } from './TopicCard.tsx';
import type { TopicSelection } from './useTopicSelection.ts';
import type { TopicsState } from './useTopics.ts';

const grid =
  'grid grid-cols-1 gap-3 @min-[520px]:grid-cols-2 @min-[520px]:gap-4 @min-[880px]:grid-cols-3';

const scrollArea = `
  fit-screen:min-h-0 fit-screen:content-start fit-screen:overflow-y-auto
  fit-screen:p-0.5 fit-screen:pb-8
  fit-screen:mask-b-from-[calc(100%-2rem)]
  fit-screen:[scrollbar-color:var(--color-line)_transparent]
  fit-screen:[scrollbar-gutter:stable] fit-screen:[scrollbar-width:thin]
`;

function TopicSkeletons({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className={grid}>
      {[0, 1, 2, 3, 4, 5].map((item) => (
        <div
          key={item}
          className="
            flex flex-col gap-2.5 rounded-[14px] border border-line bg-surface
            p-4
          "
        >
          <div className="h-4 w-7/10 rounded-md bg-field motion-safe:animate-pulse" />
          <div className="h-3 w-9/20 rounded-md bg-field motion-safe:animate-pulse" />
        </div>
      ))}
    </div>
  );
}

interface SourceButtonProps {
  active: boolean;
  onClick: () => void;
  children: string;
}

function SourceButton({ active, onClick, children }: SourceButtonProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`
        min-h-9 cursor-pointer rounded-[10px] border px-3.5 text-[13px]
        transition-[scale] duration-200 ease-out
        active:scale-[0.97]
        ${
          active
            ? 'border-accent bg-accent-tint font-medium text-accent'
            : 'border-line text-muted'
        }
      `}
    >
      {children}
    </button>
  );
}

interface TopicListProps {
  state: TopicsState;
  selection: TopicSelection;
  onRetry: () => void;
}

export function TopicList({ state, selection, onRetry }: TopicListProps) {
  const { t } = useI18n();
  const hasTopics = state.status === 'ready' && state.topics.length > 0;
  const { sources } = selection;
  const visible = selection.visibleTopics;
  const selectedVisible = visible.filter((topic) =>
    selection.selected.includes(topic.slug),
  ).length;

  return (
    <section
      aria-labelledby="topics-title"
      className="
        @container flex flex-col gap-3
        fit-screen:min-h-0 fit-screen:flex-1
      "
    >
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className="flex items-baseline gap-2">
          <h2 id="topics-title" className="text-lg font-semibold">
            {t(
              sources.own === sources.public
                ? 'dashboard.allTopics'
                : sources.own
                  ? 'dashboard.myTopics'
                  : 'dashboard.publicTopics',
            )}
          </h2>
          {hasTopics && (
            <span className="text-[13px] text-muted">
              {t('dashboard.selectedCount', {
                selected: selectedVisible,
                total: visible.length,
              })}
            </span>
          )}
        </div>
        {hasTopics && (
          <div className="flex flex-wrap items-center gap-2">
            {selection.hasOwn && (
              <>
                <SourceButton
                  active={sources.own}
                  onClick={() => selection.toggleSource('own')}
                >
                  {t('dashboard.sourceOwn')}
                </SourceButton>
                <SourceButton
                  active={sources.public}
                  onClick={() => selection.toggleSource('public')}
                >
                  {t('dashboard.sourcePublic')}
                </SourceButton>
              </>
            )}
            <button
              type="button"
              disabled={!selection.canSelect}
              onClick={selection.toggleAll}
              className={`
                min-h-9 cursor-pointer rounded-[10px] border border-success-line
                bg-success-surface px-3.5 text-[13px] font-medium text-success
                transition-[scale] duration-200 ease-out
                not-disabled:active:scale-[0.97]
                disabled:cursor-not-allowed disabled:opacity-50
                ${selection.hasOwn ? 'ml-2' : ''}
              `}
            >
              {t(
                selection.allSelected
                  ? 'dashboard.clearSelection'
                  : 'dashboard.selectAll',
              )}
            </button>
          </div>
        )}
      </div>

      {state.status === 'loading' && (
        <TopicSkeletons label={t('dashboard.loading')} />
      )}

      {state.status === 'error' && (
        <div
          className="
            flex flex-col items-start gap-3 rounded-2xl border
            border-danger-line bg-danger-surface p-5
          "
        >
          <div role="alert" className="flex items-start gap-2.5">
            <AlertIcon className="mt-px size-5 flex-none text-danger" />
            <div className="flex flex-col gap-1">
              <span className="text-[17px] font-semibold">
                {t('dashboard.errorTitle')}
              </span>
              <p className="text-sm leading-5">{t(errorKey(state.code))}</p>
            </div>
          </div>
          <Button variant="danger" onClick={onRetry}>
            {t('dashboard.retry')}
          </Button>
        </div>
      )}

      {state.status === 'ready' && state.topics.length === 0 && (
        <div
          className="
            flex flex-col gap-1.5 rounded-2xl border border-dashed border-line
            p-6
          "
        >
          <span className="text-[17px] font-semibold">
            {t('dashboard.emptyTitle')}
          </span>
          <p className="text-sm leading-5 text-muted">
            {t('dashboard.emptyText')}
          </p>
        </div>
      )}

      {hasTopics && (
        <ul className={classes(grid, scrollArea)}>
          {visible.map((topic) => (
            <TopicCard
              key={topic.slug}
              topic={topic}
              checked={selection.selected.includes(topic.slug)}
              disabled={selection.isDisabled(topic)}
              onToggle={() => selection.toggle(topic.slug)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
