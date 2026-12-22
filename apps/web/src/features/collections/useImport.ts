import { useState } from 'react';
import type {
  ImportPreview,
  ImportResult,
} from '../../../../api/src/collections/import-service.ts';
import { cleanImport, confirmImport, previewImport } from '../../api.ts';
import type { MessageKey } from '../../i18n/en.ts';
import { errorKey } from '../../i18n/errors.ts';
import { toFailure } from './useCollections.ts';

const maxFileBytes = 100_000;

export const maxAiTextLength = 30_000;

export function looksLikeQuestions(text: string): boolean {
  const lines = text.split(/\r\n|\r|\n/).filter((line) => line.trim() !== '');
  return lines.length >= 2 && lines.some((line) => line.includes('?'));
}

type State =
  | { status: 'idle' }
  | { status: 'busy' }
  | { status: 'cleaning' }
  | { status: 'failed'; key: MessageKey }
  | {
      status: 'preview';
      content: string;
      preview: ImportPreview;
      cleaned: boolean;
      droppedCount: number;
    }
  | { status: 'done'; result: ImportResult };

export function useImport(
  collectionId: string,
  onImported: (result: ImportResult) => void,
  onCleaned: (content: string) => void,
) {
  const [state, setState] = useState<State>({ status: 'idle' });

  async function preview(size: number, read: () => Promise<string>) {
    if (size > maxFileBytes) {
      setState({ status: 'failed', key: 'import.tooBig' });
      return;
    }
    setState({ status: 'busy' });
    try {
      const content = await read();
      const result = await previewImport(collectionId, content);
      setState({
        status: 'preview',
        content,
        preview: result,
        cleaned: false,
        droppedCount: 0,
      });
    } catch (error) {
      setState({ status: 'failed', key: errorKey(toFailure(error)) });
    }
  }

  function choose(file: File) {
    return preview(file.size, () => file.text());
  }

  function choosePasted(text: string) {
    if (!looksLikeQuestions(text)) {
      setState({ status: 'failed', key: 'import.notQuestions' });
      return Promise.resolve();
    }
    const size = new TextEncoder().encode(text).length;
    return preview(size, () => Promise.resolve(text));
  }

  async function confirm(includeDuplicates = false) {
    if (state.status !== 'preview') return;
    const { content } = state;
    setState({ status: 'busy' });
    try {
      const result = await confirmImport(
        collectionId,
        content,
        includeDuplicates,
      );
      setState({ status: 'done', result });
      onImported(result);
    } catch (error) {
      setState({ status: 'failed', key: errorKey(toFailure(error)) });
    }
  }

  async function cleanWithAi() {
    if (state.status !== 'preview' || state.cleaned) return;
    const { content } = state;
    setState({ status: 'cleaning' });
    try {
      const cleaned = await cleanImport(collectionId, content);
      if (cleaned.itemCount === 0) {
        setState({ status: 'failed', key: 'import.ai.nothingFound' });
        return;
      }
      onCleaned(cleaned.content);
      const result = await previewImport(collectionId, cleaned.content);
      setState({
        status: 'preview',
        content: cleaned.content,
        preview: result,
        cleaned: true,
        droppedCount: cleaned.droppedCount,
      });
    } catch (error) {
      setState({ status: 'failed', key: errorKey(toFailure(error)) });
    }
  }

  function reset() {
    setState({ status: 'idle' });
  }

  return { state, choose, choosePasted, confirm, cleanWithAi, reset };
}
