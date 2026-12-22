import { useState } from 'react';
import { Button } from '../../components/Button.tsx';
import { CopyIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import type { Language } from '../../lib/language.ts';

interface ImportPromptProps {
  language: Language;
  topic: string;
  className: string;
  onCopy: () => void;
}

export function ImportPrompt({
  language,
  topic,
  className,
  onCopy,
}: ImportPromptProps) {
  const { t } = useI18n();
  const languageName = language === 'uk' ? 'Ukrainian' : 'English';
  const [copied, setCopied] = useState(false);
  const prompt = `You are a study question generator for a spaced repetition app.
Input:

* Topic: [${topic}]
* Difficulty: [Strong Junior / Middle]
* Number of questions: [20]
* Language: [${languageName}]
* Output file: Create an actual downloadable Markdown (.md) file by default. If Markdown file creation is unavailable, create a .txt file. If file creation is unavailable entirely, output the complete content in one Markdown code block.

Requirements:

* Generate exactly the requested number of questions.
* Prioritize questions that are most frequently asked in technical interviews.
* Cover diverse, important concepts without repetition.
* Questions must be self-contained and suitable for studying or technical interviews.
* Answers must be accurate, clear, and concise but sufficiently detailed.
* Every question must have a 1-2 line explanation that adds useful context.

Sources and accuracy:

* Search the web for every question before you write its answer.
* Base every answer on reliable sources: official documentation, a specification or another primary source, for example MDN, the ECMAScript specification, the official docs of the library or tool.
* Do not use blogs, forums, Q&A sites or AI-generated pages as the main source.
* For every question add a Source line with the exact page that confirms the answer.
* Use only a URL you actually opened and that confirms the answer. Never invent, guess or rebuild a URL from memory.
* If you cannot find a reliable source for a question, replace it with another question that you can source.
* If you cannot browse the web, say so in one line and stop instead of generating unsourced questions.

Output format example:

lang: ${language}
## <the full question>
<the answer>
Explanation: <1-2 lines>
Source: <full URL of the page you opened>
## <the full question>
<the answer>
Explanation: <1-2 lines>
Source: <full URL of the page you opened>

Formatting rules:

* First line: lang: ${language}.
* One blank line after the language declaration.
* Questions start with ## . The ## line holds the whole question, never "Question 1".
* Answer immediately follows the question on the next line.
* Explanation immediately follows the answer and is required for every question.
* Source is always the last line of a block, right after the explanation. It holds one full URL and nothing else.
* Exactly one blank line between question blocks.
* No numbering, lists, tables, introductions, conclusions, or extra headings.
* Never insert blank lines between a question, its answer, its explanation and its source. Blank lines inside code are allowed.

Generate the questions immediately. Never return a template or explain the instructions.`;

  async function copy() {
    onCopy();
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Button variant="primary" onClick={() => void copy()} className={className}>
      <CopyIcon className="size-5" />
      {t(copied ? 'import.prompt.copied' : 'import.prompt.copy')}
    </Button>
  );
}
