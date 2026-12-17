import { useState } from 'react';
import type {
  ImportPreview,
  ImportResult,
} from '../../../../api/src/collections/import-service.ts';
import { confirmImport, previewImport } from '../../api.ts';
import type { MessageKey } from '../../i18n/en.ts';
import { errorKey } from '../../i18n/errors.ts';
import { toFailure } from './useCollections.ts';

const maxFileBytes = 100_000;

type State =
  | { status: 'idle' }
  | { status: 'busy' }
  | { status: 'failed'; key: MessageKey }
  | { status: 'preview'; content: string; preview: ImportPreview }
  | { status: 'done'; result: ImportResult };

export function useImport(collectionId: string, onImported: () => void) {
  const [state, setState] = useState<State>({ status: 'idle' });

  async function choose(file: File) {
    if (file.size > maxFileBytes) {
      setState({ status: 'failed', key: 'import.tooBig' });
      return;
    }
    setState({ status: 'busy' });
    try {
      const content = await file.text();
      const preview = await previewImport(collectionId, content);
      setState({ status: 'preview', content, preview });
    } catch (error) {
      setState({ status: 'failed', key: errorKey(toFailure(error)) });
    }
  }

  async function confirm() {
    if (state.status !== 'preview') return;
    const { content } = state;
    setState({ status: 'busy' });
    try {
      const result = await confirmImport(collectionId, content);
      setState({ status: 'done', result });
      onImported();
    } catch (error) {
      setState({ status: 'failed', key: errorKey(toFailure(error)) });
    }
  }

  function reset() {
    setState({ status: 'idle' });
  }

  return { state, choose, confirm, reset };
}
