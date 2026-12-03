import { useState } from 'react';
import type { LocalizedText } from '../../../../api/src/topics/service.ts';
import { ApiError } from '../../api.ts';
import type { ClientErrorCode } from '../../i18n/errors.ts';
import type { Mode } from './useTopicSelection.ts';

export interface StartRequest {
  mode: Mode;
  topics: { slug: string; name: LocalizedText }[];
  count: number;
}

export function useStartRequest(
  onStart: (request: StartRequest) => Promise<void>,
  hasSelection: boolean,
) {
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<ClientErrorCode | null>(null);
  if (error && !hasSelection) setError(null);

  async function start(request: StartRequest) {
    setStarting(true);
    setError(null);
    try {
      await onStart(request);
    } catch (thrown) {
      setError(thrown instanceof ApiError ? thrown.code : 'unknown');
    } finally {
      setStarting(false);
    }
  }

  return { starting, error, start };
}
