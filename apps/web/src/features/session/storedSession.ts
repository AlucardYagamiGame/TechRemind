import type { Session } from './sessionReducer.ts';

const storageKey = 'techremind.session';
const modes = ['self_check', 'quiz'];
const answers = ['known', 'unknown', 'for_review'];
const outcomes = [...answers, 'skipped'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isRunningSession(value: unknown): value is Session {
  if (!isRecord(value)) return false;
  const { viewer, mode, topics, questions, outcomes: done } = value;
  return (
    (viewer === null || typeof viewer === 'string') &&
    typeof mode === 'string' &&
    modes.includes(mode) &&
    Array.isArray(topics) &&
    topics.every(
      (topic) => isRecord(topic) && typeof topic.slug === 'string',
    ) &&
    Array.isArray(questions) &&
    questions.length > 0 &&
    questions.every(
      (question) => isRecord(question) && typeof question.id === 'string',
    ) &&
    Array.isArray(done) &&
    done.length < questions.length &&
    done.every((item) => typeof item === 'string' && outcomes.includes(item)) &&
    (value.pendingAnswer === null ||
      (typeof value.pendingAnswer === 'string' &&
        answers.includes(value.pendingAnswer))) &&
    value.finished === false
  );
}

export function readStoredSession(): Session | null {
  try {
    const raw = window.sessionStorage.getItem(storageKey);
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    return isRunningSession(value) ? value : null;
  } catch {
    return null;
  }
}

export function writeStoredSession(session: Session): void {
  try {
    window.sessionStorage.setItem(storageKey, JSON.stringify(session));
  } catch {
    return;
  }
}

export function clearStoredSession(): void {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    return;
  }
}
