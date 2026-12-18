import { useId } from 'react';
import { AppFooter } from '../../components/AppFooter.tsx';
import { VerifiedBanner } from '../../components/VerifiedBanner.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import { ModeSwitch } from './ModeSwitch.tsx';
import { SessionBar } from './SessionBar.tsx';
import { SessionSetup } from './SessionSetup.tsx';
import { ShortcutCards, ShortcutSkeletons } from './ShortcutCards.tsx';
import { TopicList } from './TopicList.tsx';
import { UnselectedNotice } from './UnselectedNotice.tsx';
import { useQuestionCount } from './useQuestionCount.ts';
import { useSettingsSheet } from './useSettingsSheet.ts';
import { useShortcuts, type ShortcutKind } from './useShortcuts.ts';
import { useStartRequest, type StartRequest } from './useStartRequest.ts';
import { useTopicSelection } from './useTopicSelection.ts';
import { useCollectionTopics } from './useCollectionTopics.ts';
import { useTopics, type TopicsState } from './useTopics.ts';

interface DashboardPageProps {
  isGuest: boolean;
  showCollections?: boolean;
  onStart: (request: StartRequest) => Promise<void>;
  onStartShortcut: (
    kind: ShortcutKind,
    topics: StartRequest['topics'],
  ) => Promise<void>;
}

export function DashboardPage({
  isGuest,
  showCollections = false,
  onStart,
  onStartShortcut,
}: DashboardPageProps) {
  const { t, language } = useI18n();
  const { state, retry } = useTopics(isGuest);
  const publicTopics = state.status === 'ready' ? state.topics : [];
  const collectionTopics = useCollectionTopics(showCollections);
  const topics = [...publicTopics, ...collectionTopics];
  const listState: TopicsState =
    state.status === 'ready' ? { status: 'ready', topics } : state;
  const shortcuts = useShortcuts(isGuest);
  const totalQuestions = publicTopics.reduce(
    (sum, topic) => sum + topic.questionCount,
    0,
  );
  const selection = useTopicSelection(topics);
  const selectedTopics = topics.filter((topic) =>
    selection.selected.includes(topic.slug),
  );
  const available = selectedTopics.reduce(
    (sum, topic) => sum + topic.questionCount,
    0,
  );
  const questions = useQuestionCount(available);
  const hasSelection = selectedTopics.length > 0;
  const {
    open: sheetOpen,
    show,
    hide,
    backRef,
    openerRef,
  } = useSettingsSheet(hasSelection);
  const { starting, error, start } = useStartRequest(onStart, hasSelection);
  const startError = error ? t(errorKey(error)) : null;
  const requestStart = () =>
    start({
      mode: selection.mode,
      topics: selectedTopics.map(({ slug, name }) => ({ slug, name })),
      count: questions.count,
    });
  const panelId = useId();
  const hiddenBySheet = sheetOpen ? 'max-[1024px]:hidden' : '';
  const unselectedNames = topics
    .filter((topic) => selection.unselectedByMode.includes(topic.slug))
    .map((topic) => topic.name[language]);

  return (
    <>
      <main
        className="
          mx-auto flex w-full max-w-336 flex-1 flex-col gap-6 px-4 py-5
          min-[600px]:px-6 min-[600px]:py-7
          min-[1024px]:grid min-[1024px]:grid-cols-[minmax(0,1fr)_300px]
          min-[1024px]:content-start min-[1024px]:items-start min-[1024px]:px-8
          min-[1024px]:py-8
          fit-screen:min-h-0 fit-screen:grid-rows-[minmax(0,1fr)]
          fit-screen:pb-2
        "
      >
        <div
          className={`
            @container flex min-w-0 flex-col gap-6
            fit-screen:min-h-0 fit-screen:self-stretch
            ${hiddenBySheet}
          `}
        >
          <div className="empty:hidden">{!isGuest && <VerifiedBanner />}</div>

          <div
            className="
              flex flex-col gap-3.5
              @min-[520px]:flex-row @min-[520px]:items-end
              @min-[520px]:justify-between
            "
          >
            <div className="flex min-w-0 flex-col gap-1.5">
              <h1
                className="
                  text-[34px] leading-[1.02] font-semibold tracking-[-0.045em]
                  min-[600px]:text-[44px]
                "
              >
                {t('dashboard.title')}
              </h1>
              <p className="text-[15px] leading-5.5 text-muted">
                {t('dashboard.subtitle')}
              </p>
            </div>
            <ModeSwitch mode={selection.mode} onChange={selection.changeMode} />
          </div>

          {state.status === 'ready' && shortcuts.status === 'ready' && (
            <ShortcutCards
              shortcuts={shortcuts.shortcuts}
              isGuest={isGuest}
              totalQuestions={totalQuestions}
              onStart={(kind) => onStartShortcut(kind, publicTopics)}
            />
          )}
          {state.status !== 'error' &&
            shortcuts.status !== 'error' &&
            (state.status === 'loading' || shortcuts.status === 'loading') && (
              <ShortcutSkeletons count={isGuest ? 1 : 2} />
            )}

          {unselectedNames.length > 0 && (
            <UnselectedNotice
              names={unselectedNames}
              onDismiss={selection.dismissNotice}
            />
          )}

          <TopicList state={listState} selection={selection} onRetry={retry} />
        </div>

        {sheetOpen && (
          <button
            ref={backRef}
            type="button"
            onClick={hide}
            className="
              -mt-2 -mb-3 -ml-3 flex min-h-11 cursor-pointer items-center
              gap-1.5 self-start rounded-[10px] px-3 text-sm font-medium
              text-muted
              min-[1024px]:hidden
            "
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="size-4"
            >
              <path d="M15 6l-6 6 6 6" />
            </svg>
            {t('dashboard.setup.back')}
          </button>
        )}

        <SessionSetup
          id={panelId}
          sheetOpen={sheetOpen}
          starting={starting}
          startError={startError}
          onCloseSheet={hide}
          onStart={requestStart}
          mode={selection.mode}
          selectedTopics={selectedTopics}
          count={questions.count}
          available={available}
          onCountChange={questions.setCount}
          onRemove={selection.toggle}
          onClearAll={selection.clear}
        />
      </main>

      {!sheetOpen && (
        <SessionBar
          topicCount={selectedTopics.length}
          count={questions.count}
          panelId={panelId}
          openerRef={openerRef}
          starting={starting}
          startError={startError}
          onOpenSettings={show}
          onStart={requestStart}
        />
      )}

      <div className={hiddenBySheet || 'contents'}>
        <AppFooter />
      </div>
    </>
  );
}
