import { useState } from 'react';
import type { TopicSummary } from '../../../../api/src/topics/service.ts';
import { collectionIdOf } from '../../lib/collectionTopic.ts';

export type Mode = 'self_check' | 'quiz';
export type Source = 'own' | 'public';

export function useTopicSelection(topics: TopicSummary[]) {
  const [mode, setMode] = useState<Mode>('self_check');
  const [selected, setSelected] = useState<string[]>([]);
  const [unselectedByMode, setUnselectedByMode] = useState<string[]>([]);
  const [sources, setSources] = useState<Record<Source, boolean>>({
    own: false,
    public: false,
  });

  const isOwn = (topic: TopicSummary) => collectionIdOf(topic.slug) !== null;
  const hasOwn = topics.some(isOwn);
  const filtered = hasOwn && sources.own !== sources.public;
  const visibleTopics = filtered
    ? topics.filter((topic) => sources[isOwn(topic) ? 'own' : 'public'])
    : topics;

  function toggleSource(source: Source) {
    setSources((current) => ({ ...current, [source]: !current[source] }));
  }

  const isDisabled = (topic: TopicSummary) =>
    mode === 'quiz' && !topic.quizEnabled;
  const selectable = visibleTopics.filter((topic) => !isDisabled(topic));
  const allSelected =
    selectable.length > 0 &&
    selectable.every((topic) => selected.includes(topic.slug));

  function changeMode(next: Mode) {
    if (next === mode) return;
    setMode(next);

    const dropped =
      next === 'quiz'
        ? topics
            .filter(
              (topic) => !topic.quizEnabled && selected.includes(topic.slug),
            )
            .map((topic) => topic.slug)
        : [];
    setSelected(selected.filter((slug) => !dropped.includes(slug)));
    setUnselectedByMode(dropped);
  }

  function toggle(slug: string) {
    setSelected((current) =>
      current.includes(slug)
        ? current.filter((item) => item !== slug)
        : [...current, slug],
    );
  }

  function toggleAll() {
    const slugs = selectable.map((topic) => topic.slug);
    setSelected((current) =>
      allSelected
        ? current.filter((slug) => !slugs.includes(slug))
        : [...current, ...slugs.filter((slug) => !current.includes(slug))],
    );
  }

  function clear() {
    setSelected([]);
  }

  function dismissNotice() {
    setUnselectedByMode([]);
  }

  return {
    mode,
    selected,
    sources,
    hasOwn,
    visibleTopics,
    toggleSource,
    unselectedByMode,
    allSelected,
    canSelect: selectable.length > 0,
    isDisabled,
    changeMode,
    toggle,
    toggleAll,
    clear,
    dismissNotice,
  };
}

export type TopicSelection = ReturnType<typeof useTopicSelection>;
