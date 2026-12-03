import { useState } from 'react';
import type { TopicSummary } from '../../../../api/src/topics/service.ts';

export type Mode = 'self_check' | 'quiz';

export function useTopicSelection(topics: TopicSummary[]) {
  const [mode, setMode] = useState<Mode>('self_check');
  const [selected, setSelected] = useState<string[]>([]);
  const [unselectedByMode, setUnselectedByMode] = useState<string[]>([]);

  const isDisabled = (topic: TopicSummary) =>
    mode === 'quiz' && !topic.quizEnabled;
  const selectable = topics.filter((topic) => !isDisabled(topic));
  const allSelected =
    selectable.length > 0 && selected.length >= selectable.length;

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
    setSelected(allSelected ? [] : selectable.map((topic) => topic.slug));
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
