import { useEffect, useState } from 'react';
import type { QuestionDto } from '../../../../api/src/collections/question-service.ts';
import type { CollectionDto } from '../../../../api/src/collections/service.ts';
import type { QuestionBody } from '../../../../api/src/collections/schemas.ts';
import {
  ApiError,
  createQuestion,
  deleteQuestion,
  fetchCollection,
  fetchCollectionQuestions,
  renameCollection,
  updateQuestion,
} from '../../api.ts';
import { toFailure, type Failure } from './useCollections.ts';

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'not_found' }
  | { status: 'ready'; collection: CollectionDto; questions: QuestionDto[] };

export function useCollectionEditor(id: string) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      fetchCollection(id, signal),
      fetchCollectionQuestions(id, signal),
    ])
      .then(([{ collection }, { questions }]) => {
        if (!signal.aborted)
          setState({ status: 'ready', collection, questions });
      })
      .catch((error: unknown) => {
        if (signal.aborted) return;
        setState(
          error instanceof ApiError && error.status === 404
            ? { status: 'not_found' }
            : { status: 'error' },
        );
      });
    return () => controller.abort();
  }, [id, attempt]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  }

  function change(update: (list: QuestionDto[]) => QuestionDto[]) {
    setState((current) =>
      current.status === 'ready'
        ? { ...current, questions: update(current.questions) }
        : current,
    );
  }

  async function add(body: QuestionBody): Promise<Failure> {
    try {
      const { question } = await createQuestion(id, body);
      change((list) => [...list, question]);
      return null;
    } catch (error) {
      return toFailure(error);
    }
  }

  async function update(
    questionId: string,
    body: QuestionBody,
  ): Promise<Failure> {
    try {
      const { question } = await updateQuestion(id, questionId, body);
      change((list) =>
        list.map((item) => (item.id === questionId ? question : item)),
      );
      return null;
    } catch (error) {
      return toFailure(error);
    }
  }

  async function remove(questionId: string): Promise<Failure> {
    try {
      await deleteQuestion(id, questionId);
      change((list) => list.filter((item) => item.id !== questionId));
      return null;
    } catch (error) {
      return toFailure(error);
    }
  }

  async function removeMany(questionIds: string[]): Promise<Failure> {
    for (const questionId of questionIds) {
      const failure = await remove(questionId);
      if (failure) return failure;
    }
    return null;
  }

  async function rename(title: string): Promise<Failure> {
    try {
      const { collection } = await renameCollection(id, title);
      setState((current) =>
        current.status === 'ready' ? { ...current, collection } : current,
      );
      return null;
    } catch (error) {
      return toFailure(error);
    }
  }

  async function reload() {
    try {
      const { questions } = await fetchCollectionQuestions(id);
      change(() => questions);
    } catch {
      return;
    }
  }

  return { state, retry, add, update, remove, removeMany, rename, reload };
}
