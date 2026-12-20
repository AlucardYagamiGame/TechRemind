import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import type { QuestionDto } from '../../../../api/src/collections/question-service.ts';
import type { QuestionBody } from '../../../../api/src/collections/schemas.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { PillChoice } from '../../components/PillChoice.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import type { MessageKey } from '../../i18n/en.ts';
import { normalizeSource, splitSource } from '../../lib/source.ts';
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

type Choice = (typeof languages)[number];

const choiceLabels: Record<Choice, MessageKey> = {
  uk: 'editor.form.uk',
  en: 'editor.form.en',
};

const filled = (text: string | undefined) => (text ?? '').trim() !== '';

function initialChoice(
  question: QuestionDto | undefined,
  language: Choice,
): Choice | null {
  if (!question) return 'en';
  const other: Choice = language === 'uk' ? 'en' : 'uk';
  return filled(question.prompt[language]) ? language : other;
}

function isValid(body: QuestionBody, choice: Choice): boolean {
  return (
    filled(body.prompt[choice]) &&
    filled(body.answer[choice]) &&
    filled(body.explanation?.[choice])
  );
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
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const area = ref.current;
    if (!area) return;
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight + 2}px`;
  }, [value]);

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="
          text-sm font-medium
          after:ml-0.5 after:content-['*']
        "
      >
        {label}
      </label>
      <textarea
        ref={ref}
        id={id}
        rows={1}
        aria-required="true"
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="
          max-h-96 w-full resize-none overflow-y-auto rounded-xl border
          border-line bg-field px-3.5 py-3 text-[15px] text-ink
          focus:border-accent focus:ring-3 focus:ring-accent/25
          [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]
          focus:outline-hidden
        "
      />
    </div>
  );
}

function initialSource(question: QuestionDto | undefined): string {
  if (!question) return '';
  return (
    splitSource(question.explanation.en).source ??
    splitSource(question.explanation.uk).source ??
    ''
  );
}

function withSource(text: string, source: string): string {
  return text.trim() === '' || source === ''
    ? text
    : `${text}\nSource: ${source}`;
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
  const { t, language } = useI18n();
  const [body, setBody] = useState<QuestionBody>(
    question
      ? {
          prompt: question.prompt,
          answer: question.answer,
          explanation: {
            uk: splitSource(question.explanation.uk).text,
            en: splitSource(question.explanation.en).text,
          },
        }
      : blank,
  );
  const [source, setSource] = useState(initialSource(question));
  const link = source.trim() === '' ? '' : normalizeSource(source);
  const sourceValid = link !== null;
  const sourceId = useId();
  const [choice, setChoice] = useState<Choice | null>(
    initialChoice(question, language),
  );
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);
  const formId = useId();

  function change(
    kind: Kind,
    language: (typeof languages)[number],
    value: string,
  ) {
    setBody((current) => ({
      ...current,
      [kind]: { ...current[kind], [language]: value },
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!choice || !isValid(body, choice) || !sourceValid) return;
    setBusy(true);
    const result = await onSubmit({
      ...body,
      explanation: {
        uk: withSource(body.explanation?.uk ?? '', link ?? ''),
        en: withSource(body.explanation?.en ?? '', link ?? ''),
      },
    });
    setBusy(false);
    if (result === null) onClose();
    else setFailure(result);
  }

  return (
    <form
      onSubmit={submit}
      className="
        grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3
        max-[600px]:grid-cols-1
      "
    >
      <fieldset className="flex flex-col gap-1.5 justify-self-start">
        <legend className="mb-1.5 text-sm font-medium">
          {t('editor.form.language')}
        </legend>
        <PillChoice
          name={formId}
          value={choice}
          options={languages.map((item) => ({
            value: item,
            label: t(choiceLabels[item]),
          }))}
          onChange={setChoice}
        />
      </fieldset>
      <div
        className="
          grid w-72 grid-cols-2 gap-2
          max-[600px]:order-last max-[600px]:w-full
        "
      >
        <Button
          type="submit"
          disabled={
            busy || choice === null || !isValid(body, choice) || !sourceValid
          }
          className="min-h-11"
        >
          {t('editor.save')}
        </Button>
        <Button variant="cancel" onClick={onClose}>
          {t('editor.cancel')}
        </Button>
      </div>
      {(choice ? [choice] : []).map((language) => (
        <div key={language} className="col-span-full flex flex-col gap-3">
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
      {choice && (
        <div className="col-span-full flex flex-col gap-1.5">
          <label htmlFor={sourceId} className="text-sm font-medium">
            {t('editor.form.source')}
          </label>
          <input
            id={sourceId}
            type="text"
            inputMode="url"
            maxLength={2048}
            value={source}
            aria-invalid={!sourceValid}
            onChange={(event) => setSource(event.target.value)}
            className="
              w-full rounded-xl border border-line bg-field px-3.5 py-3
              text-[15px] text-ink
              focus:border-accent focus:ring-3 focus:ring-accent/25
              focus:outline-hidden
              aria-invalid:border-danger
            "
          />
        </div>
      )}
      {failure && (
        <div className="col-span-full">
          <Alert tone="error">{t(errorKey(failure))}</Alert>
        </div>
      )}
    </form>
  );
}
