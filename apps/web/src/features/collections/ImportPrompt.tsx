import { useState } from 'react';
import { Button } from '../../components/Button.tsx';
import { CopyIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import type { Language } from '../../lib/language.ts';

interface ImportPromptProps {
  language: Language;
  className: string;
}

export function ImportPrompt({ language, className }: ImportPromptProps) {
  const { t } = useI18n();
  const languageName = language === 'uk' ? 'Ukrainian' : 'English';
  const [copied, setCopied] = useState(false);
  const prompt = `You are a study question generator for a spaced repetition app.
Input:

* Topic: [JavaScript]
* Number of questions: [20]
* Language: ${language}
* Output file: [md ot txt]

Requirements:

* Generate exactly the requested number of questions.
* Prioritize questions that are most frequently asked in technical interviews.
* Cover diverse, important concepts without repetition.
* Questions must be self-contained and suitable for studying or technical interviews.
* Answers must be accurate, clear, and concise but sufficiently detailed.
* Add explanations only when they provide useful additional context.
* Use only ${languageName}.

Output format example:

lang: ${language}
## <the full question>
<the answer>
Explanation: <1-2 lines>
## <the full question>
<the answer>
Explanation: <1-2 lines>

Formatting rules:

* First line: lang: ${language}.
* One blank line after the language declaration.
* Questions start with ## . The ## line holds the whole question, never "Question 1".
* Answer immediately follows the question on the next line.
* Explanation, if present, immediately follows the answer.
* Exactly one blank line between question blocks.
* No numbering, lists, tables, introductions, conclusions, or extra headings.
* Never insert blank lines between a question, its answer, and its explanation (blank lines inside code are allowed).

Generate the questions immediately. Never return a template or explain the instructions.`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button
      variant="secondary"
      onClick={() => void copy()}
      className={className}
    >
      <CopyIcon className="size-5" />
      {t(copied ? 'import.prompt.copied' : 'import.prompt.copy')}
    </Button>
  );
}
