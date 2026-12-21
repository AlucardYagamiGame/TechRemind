import { useEffect, useState } from 'react';
import type { CollectionSummaryDto } from '../../../../api/src/collections/service.ts';
import type { TranslateResult } from '../../../../api/src/collections/translation-service.ts';
import {
  ApiError,
  createCollection,
  deleteCollection,
  fetchCollections,
  renameCollection,
  translateCollection,
} from '../../api.ts';
import type { ClientErrorCode } from '../../i18n/errors.ts';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; collections: CollectionSummaryDto[] };

export type Failure = ClientErrorCode | null;

export const toFailure = (error: unknown): ClientErrorCode =>
  error instanceof ApiError ? error.code : 'unknown';

export function useCollections() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchCollections(controller.signal)
      .then(({ collections }) => {
        if (!controller.signal.aborted)
          setState({ status: 'ready', collections });
      })
      .catch(() => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      });
    return () => controller.abort();
  }, [attempt]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  function change(
    update: (list: CollectionSummaryDto[]) => CollectionSummaryDto[],
  ) {
    setState((current) =>
      current.status === 'ready'
        ? { status: 'ready', collections: update(current.collections) }
        : current,
    );
  }

  async function create(
    title: string,
  ): Promise<{ id: string | null; failure: Failure }> {
    try {
      const { collection } = await createCollection(title);
      change((list) => [
        {
          id: collection.id,
          title: collection.title,
          questionCount: 0,
          translated: { uk: 0, en: 0 },
          reviewedCount: 0,
          readinessPercent: 0,
          createdAt: collection.createdAt,
          updatedAt: collection.updatedAt,
        },
        ...list,
      ]);
      return { id: collection.id, failure: null };
    } catch (error) {
      return { id: null, failure: toFailure(error) };
    }
  }

  async function rename(id: string, title: string): Promise<Failure> {
    try {
      const { collection } = await renameCollection(id, title);
      change((list) =>
        list.map((item) =>
          item.id === id
            ? {
                ...item,
                title: collection.title,
                updatedAt: collection.updatedAt,
              }
            : item,
        ),
      );
      return null;
    } catch (error) {
      return toFailure(error);
    }
  }

  async function remove(id: string): Promise<Failure> {
    try {
      await deleteCollection(id);
      change((list) => list.filter((item) => item.id !== id));
      return null;
    } catch (error) {
      return toFailure(error);
    }
  }

  async function translate(
    id: string,
  ): Promise<{ result: TranslateResult | null; failure: Failure }> {
    try {
      const result = await translateCollection(id);
      fetchCollections().then(
        ({ collections }) => setState({ status: 'ready', collections }),
        () => undefined,
      );
      return { result, failure: null };
    } catch (error) {
      return { result: null, failure: toFailure(error) };
    }
  }

  return { state, retry, create, rename, remove, translate };
}
