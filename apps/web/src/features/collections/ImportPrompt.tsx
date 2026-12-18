import { useState } from 'react';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';

export function ImportPrompt() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const prompt = `You are a study question generator for a spaced repetition app.
Input:

* Topic: [JavaScript]
* Number of questions: [20]
* Language: [uk or en]
* Output file: [md ot txt]

Requirements:

* Generate exactly the requested number of questions.
* Prioritize questions that are most frequently asked in technical interviews.
* Cover diverse, important concepts without repetition.
* Questions must be self-contained and suitable for studying or technical interviews.
* Answers must be accurate, clear, and concise but sufficiently detailed.
* Add explanations only when they provide useful additional context.
* Use only the selected language: uk (Ukrainian) or en (English).

Output format example:

lang: en
## <the full question>
<the answer>
Explanation: <1-2 lines>
## <the full question>
<the answer>
Explanation: <1-2 lines>

Formatting rules:

* First line: lang: uk or lang: en.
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
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex items-center gap-3">
      <Button variant="secondary" onClick={() => void copy()}>
        {t('import.prompt.copy')}
      </Button>
      {copied && (
        <span className="text-sm text-muted">{t('import.prompt.copied')}</span>
      )}
    </div>
  );
}
