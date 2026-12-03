import { useState } from 'react';
import { saveProgress } from '../../api.ts';
import type { AnswerStatus } from './sessionReducer.ts';
import { useOnPage } from './useOnPage.ts';

export function useSaveAnswer(questionId: string) {
  const onPage = useOnPage();
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>(
    'idle',
  );

  async function save(status: AnswerStatus): Promise<boolean> {
    setState('saving');
    try {
      await saveProgress(questionId, status);
    } catch {
      if (onPage.current) setState('failed');
      return false;
    }
    if (!onPage.current) return false;
    setState('saved');
    return true;
  }

  return {
    saving: state === 'saving',
    saved: state === 'saved',
    failed: state === 'failed',
    save,
  };
}
