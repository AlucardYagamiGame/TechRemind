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
  | 'explanation_too_long'
  | 'unclosed_code_block';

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
const FENCE_OPENER = /^ {0,3}(`{3,}|~{3,})/;
const FENCE_CLOSER = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;
const QUESTION_HEADING = /^##[ \t]/;
const BOLD_PROMPT = /^\*\*((?:(?!\*\*).)+)\*\*$/;
const UNDERSCORE_BOLD_PROMPT = /^__((?:(?!__).)*\s(?:(?!__).)*)__$/;

interface Fence {
  character: string;
  length: number;
  line: number;
}

interface Draft {
  line: number;
  prompt: string;
  answer: string[];
  explanation: string[];
  inExplanation: boolean;
  unclosedFenceLine: number | null;
}

function joinWithoutBlankEdges(lines: readonly string[]): string {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start]!.trim() === '') start += 1;
  while (end > start && lines[end - 1]!.trim() === '') end -= 1;
  return lines.slice(start, end).join('\n');
}

function unwrapBold(prompt: string): string {
  const match = BOLD_PROMPT.exec(prompt) ?? UNDERSCORE_BOLD_PROMPT.exec(prompt);
  return match ? match[1]!.trim() : prompt;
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
  let fence: Fence | null = null;

  const finishDraft = (): void => {
    if (draft === null) return;
    const finished = draft;
    draft = null;
    if (finished.unclosedFenceLine !== null) {
      addError(finished.unclosedFenceLine, 'unclosed_code_block');
      return;
    }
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

    if (fence !== null && draft !== null) {
      (draft.inExplanation ? draft.explanation : draft.answer).push(text);
      const closer = FENCE_CLOSER.exec(text);
      if (
        closer !== null &&
        closer[1]![0] === fence.character &&
        closer[1]!.length >= fence.length
      ) {
        fence = null;
        draft.unclosedFenceLine = null;
      }
      continue;
    }

    if (QUESTION_HEADING.test(text)) {
      finishDraft();
      draft = {
        line: lineNumber,
        prompt: unwrapBold(text.slice(2).trim()),
        answer: [],
        explanation: [],
        inExplanation: false,
        unclosedFenceLine: null,
      };
      continue;
    }

    if (draft === null) {
      const isTitle = /^#[ \t]/.test(text);
      if (text.trim() !== '' && !isTitle)
        addError(lineNumber, 'text_outside_question');
      continue;
    }

    const opener = FENCE_OPENER.exec(text);
    if (opener !== null) {
      fence = {
        character: opener[1]![0]!,
        length: opener[1]!.length,
        line: lineNumber,
      };
      draft.unclosedFenceLine = lineNumber;
      (draft.inExplanation ? draft.explanation : draft.answer).push(text);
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

function guardLine(text: string, inExplanation: boolean): string {
  const startsItem = QUESTION_HEADING.test(text);
  const startsExplanation =
    !inExplanation && text.toLowerCase().startsWith(EXPLANATION_MARKER);
  return startsItem || startsExplanation ? ` ${text}` : text;
}

function guardSection(text: string, inExplanation: boolean): string[] {
  let fence: Omit<Fence, 'line'> | null = null;
  return text.split(/\r\n|\r|\n/).map((line) => {
    if (fence !== null) {
      const closer = FENCE_CLOSER.exec(line);
      if (
        closer !== null &&
        closer[1]![0] === fence.character &&
        closer[1]!.length >= fence.length
      )
        fence = null;
      return line;
    }
    const opener = FENCE_OPENER.exec(line);
    if (opener !== null) {
      fence = { character: opener[1]![0]!, length: opener[1]!.length };
      return line;
    }
    return guardLine(line, inExplanation);
  });
}

export interface CollectionTextItem {
  prompt: string;
  answer: string;
  explanation?: string;
}

export function formatCollectionText(
  language: CollectionLanguage,
  items: readonly CollectionTextItem[],
): string {
  const blocks = items.map((item) => {
    const prompt = item.prompt.replace(/\s+/g, ' ').trim();
    const lines = [`## ${prompt}`, ...guardSection(item.answer, false)];
    const explanation = item.explanation?.trim() ?? '';
    if (explanation !== '')
      lines.push('Explanation:', ...guardSection(explanation, true));
    return lines.join('\n');
  });
  return [`lang: ${language}`, ...blocks].join('\n\n');
}

export function looksLikeQuestions(text: string): boolean {
  const lines = text.split(/\r\n|\r|\n/).filter((line) => line.trim() !== '');
  return lines.length >= 2 && lines.some((line) => line.includes('?'));
}
