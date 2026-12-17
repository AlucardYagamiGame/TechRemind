import { useId, useState, type FormEvent } from 'react';
import type { QuestionDto } from '../../../../api/src/collections/question-service.ts';
import type { QuestionBody } from '../../../../api/src/collections/schemas.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import type { MessageKey } from '../../i18n/en.ts';
import type { Failure } from './useCollections.ts';

const languages = ['uk', 'en'] as const;
const maxLength = 5000;

const blank: QuestionBody = {
  prompt: { uk: '', en: '' },
  answer: { uk: '', en: '' },
  explanation: { uk: '', en: '' },
};

type Kind = 'prompt' | 'answer' | 'explanation';

const labels: Record<Kind, Record<(typeof languages)[number], MessageKey>> = {
  prompt: {
    uk: 'editor.form.promptUk',
    en: 'editor.form.promptEn',
  },
  answer: {
    uk: 'editor.form.answerUk',
    en: 'editor.form.answerEn',
  },
  explanation: {
    uk: 'editor.form.explanationUk',
    en: 'editor.form.explanationEn',
  },
};

function isValid({ prompt, answer, explanation }: QuestionBody): boolean {
  const filled = (text: string | undefined) => (text ?? '').trim() !== '';
  const complete = languages.filter(
    (language) => filled(prompt[language]) && filled(answer[language]),
  );
  const broken = languages.some(
    (language) =>
      filled(prompt[language]) !== filled(answer[language]) ||
      (filled(explanation?.[language]) && !filled(prompt[language])),
  );
  return complete.length > 0 && !broken;
}

function Area({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        rows={2}
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="
          w-full resize-y rounded-xl border border-line bg-field px-3.5 py-3
          text-[15px] text-ink
          focus:border-accent focus:ring-3 focus:ring-accent/25
          focus:outline-hidden
        "
      />
    </div>
  );
}

interface QuestionFormProps {
  question?: QuestionDto;
  onSubmit: (body: QuestionBody) => Promise<Failure>;
  onClose: () => void;
}

export function QuestionForm({
  question,
  onSubmit,
  onClose,
}: QuestionFormProps) {
  const { t } = useI18n();
  const [body, setBody] = useState<QuestionBody>(
    question
      ? {
          prompt: question.prompt,
          answer: question.answer,
          explanation: question.explanation,
        }
      : blank,
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);
  const [invalid, setInvalid] = useState(false);

  function change(
    kind: Kind,
    language: (typeof languages)[number],
    value: string,
  ) {
    setInvalid(false);
    setBody((current) => ({
      ...current,
      [kind]: { ...current[kind], [language]: value },
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!isValid(body)) {
      setInvalid(true);
      return;
    }
    setBusy(true);
    const result = await onSubmit(body);
    setBusy(false);
    if (result === null) onClose();
    else setFailure(result);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      {languages.map((language) => (
        <div key={language} className="flex flex-col gap-3">
          {(['prompt', 'answer', 'explanation'] as const).map((kind) => (
            <Area
              key={kind}
              label={t(labels[kind][language])}
              value={body[kind]?.[language] ?? ''}
              onChange={(value) => change(kind, language, value)}
            />
          ))}
        </div>
      ))}
      {invalid && <Alert tone="error">{t('editor.form.invalid')}</Alert>}
      {failure && <Alert tone="error">{t(errorKey(failure))}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy} className="min-h-11">
          {t('editor.save')}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          {t('editor.cancel')}
        </Button>
      </div>
    </form>
  );
}
