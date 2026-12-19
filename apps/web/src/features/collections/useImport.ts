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

  async function preview(size: number, read: () => Promise<string>) {
    if (size > maxFileBytes) {
      setState({ status: 'failed', key: 'import.tooBig' });
      return;
    }
    setState({ status: 'busy' });
    try {
      const content = await read();
      const result = await previewImport(collectionId, content);
      setState({ status: 'preview', content, preview: result });
    } catch (error) {
      setState({ status: 'failed', key: errorKey(toFailure(error)) });
    }
  }

  function choose(file: File) {
    return preview(file.size, () => file.text());
  }

  function choosePasted(text: string) {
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
      onImported();
    } catch (error) {
      setState({ status: 'failed', key: errorKey(toFailure(error)) });
    }
  }

  function reset() {
    setState({ status: 'idle' });
  }

  return { state, choose, choosePasted, confirm, reset };
}
