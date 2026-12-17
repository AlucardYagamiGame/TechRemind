export type CollectionLanguage = 'uk' | 'en';

export type ParseErrorCode =
  | 'missing_language'
  | 'unknown_language'
  | 'invalid_character'
  | 'text_outside_question'
  | 'empty_prompt'
  | 'empty_answer'
  | 'prompt_too_long'
  | 'answer_too_long'
  | 'explanation_too_long';

export interface ParsedItem {
  line: number;
  prompt: string;
  answer: string;
  explanation: string;
}

export interface ParseError {
  line: number;
  code: ParseErrorCode;
}

export interface ParseResult {
  language: CollectionLanguage | null;
  items: ParsedItem[];
  errors: ParseError[];
}

export interface ParseOptions {
  maxFieldLength: number;
}

export const maxParseErrors = 100;

const EXPLANATION_MARKER = 'explanation:';
const LANGUAGE_MARKER = 'lang:';
const QUESTION_HEADING = /^##[ \t]/;

interface Draft {
  line: number;
  prompt: string;
  answer: string[];
  explanation: string[];
  inExplanation: boolean;
}

function joinWithoutBlankEdges(lines: readonly string[]): string {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.trim() === '') start += 1;
  while (end > start && lines[end - 1]!.trim() === '') end -= 1;
  return lines.slice(start, end).join('\n');
}

function readLanguage(value: string): CollectionLanguage | null {
  const language = value.trim().toLowerCase();
  return language === 'uk' || language === 'en' ? language : null;
}

export function parseCollectionText(
  content: string,
  options: ParseOptions,
): ParseResult {
  const lines = content.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const items: ParsedItem[] = [];
  const errors: ParseError[] = [];

  const addError = (line: number, code: ParseErrorCode): void => {
    if (errors.length < maxParseErrors) errors.push({ line, code });
  };

  lines.forEach((text, index) => {
    if (text.includes('\u0000')) addError(index + 1, 'invalid_character');
  });
  if (errors.length > 0) return { language: null, items, errors };

  let first = 0;
  while (first < lines.length && lines[first]!.trim() === '') first += 1;
  if (first >= lines.length) {
    addError(1, 'missing_language');
    return { language: null, items, errors };
  }
  const languageLine = lines[first]!;
  if (!languageLine.trim().toLowerCase().startsWith(LANGUAGE_MARKER)) {
    addError(first + 1, 'missing_language');
    return { language: null, items, errors };
  }
  const language = readLanguage(
    languageLine.trim().slice(LANGUAGE_MARKER.length),
  );
  if (language === null) {
    addError(first + 1, 'unknown_language');
    return { language: null, items, errors };
  }

  let draft: Draft | null = null;

  const finishDraft = (): void => {
    if (draft === null) return;
    const finished = draft;
    draft = null;
    const answer = joinWithoutBlankEdges(finished.answer);
    const explanation = joinWithoutBlankEdges(finished.explanation);
    const before = errors.length;
    if (finished.prompt === '') addError(finished.line, 'empty_prompt');
    else if (finished.prompt.length > options.maxFieldLength)
      addError(finished.line, 'prompt_too_long');
    if (answer === '') addError(finished.line, 'empty_answer');
    else if (answer.length > options.maxFieldLength)
      addError(finished.line, 'answer_too_long');
    if (explanation.length > options.maxFieldLength)
      addError(finished.line, 'explanation_too_long');
    if (errors.length === before)
      items.push({
        line: finished.line,
        prompt: finished.prompt,
        answer,
        explanation,
      });
  };

  for (let index = first + 1; index < lines.length; index += 1) {
    const text = lines[index]!;
    const lineNumber = index + 1;

    if (QUESTION_HEADING.test(text)) {
      finishDraft();
      draft = {
        line: lineNumber,
        prompt: text.slice(2).trim(),
        answer: [],
        explanation: [],
        inExplanation: false,
      };
      continue;
    }

    if (draft === null) {
      const isTitle = /^#[ \t]/.test(text);
      if (text.trim() !== '' && !isTitle)
        addError(lineNumber, 'text_outside_question');
      continue;
    }

    if (
      !draft.inExplanation &&
      text.toLowerCase().startsWith(EXPLANATION_MARKER)
    ) {
      draft.inExplanation = true;
      draft.explanation.push(text.slice(EXPLANATION_MARKER.length).trim());
      continue;
    }

    (draft.inExplanation ? draft.explanation : draft.answer).push(text);
  }

  finishDraft();
  return { language, items, errors };
}
