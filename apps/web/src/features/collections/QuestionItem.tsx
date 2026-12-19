import { useState } from 'react';
import type { QuestionDto } from '../../../../api/src/collections/question-service.ts';
import type { QuestionBody } from '../../../../api/src/collections/schemas.ts';
import { PencilIcon, TrashCanIcon } from '../../components/icons.tsx';
import { SourceLink } from '../../components/SourceLink.tsx';
import { classes } from '../../lib/classes.ts';
import {
  deleteIconButtonClass,
  editIconButtonClass,
} from '../../lib/iconButtonClass.ts';
import { useI18n } from '../../hooks/useI18n.ts';
import type { Language } from '../../lib/language.ts';
import { splitSource } from '../../lib/source.ts';
import { QuestionForm } from './QuestionForm.tsx';
import type { Failure } from './useCollections.ts';

const languageNames: Record<Language, string> = {
  uk: 'Українська',
  en: 'English',
};

interface QuestionItemProps {
  question: QuestionDto;
  number: number;
  selected: boolean;
  onSelect: () => void;
  onUpdate: (body: QuestionBody) => Promise<Failure>;
  onDelete: () => void;
}

type Mode = 'view' | 'edit';

export function QuestionItem({
  question,
  number,
  selected,
  onSelect,
  onUpdate,
  onDelete,
}: QuestionItemProps) {
  const { t, language } = useI18n();
  const [mode, setMode] = useState<Mode>('view');
  const other: Language = language === 'uk' ? 'en' : 'uk';
  const shown = question.prompt[language] !== '' ? language : other;
  const { text: explanation, source } = splitSource(
    question.explanation[shown],
  );
  const onlyOne =
    question.prompt[language] === '' || question.prompt[other] === '';

  const viewing = mode === 'view';
  return (
    <li
      onClick={viewing ? onSelect : undefined}
      className={classes(
        'flex flex-col gap-2 rounded-2xl border p-4',
        selected ? 'border-accent bg-selected' : 'border-line bg-surface',
        viewing ? 'cursor-pointer' : '',
      )}
    >
      {mode === 'edit' ? (
        <QuestionForm
          question={question}
          onSubmit={onUpdate}
          onClose={() => setMode('view')}
        />
      ) : (
        <>
          <div className="flex items-start gap-3">
            <h2 className="flex-1 pt-2 text-[17px] font-semibold">
              <span className="text-muted">{number}. </span>
              {question.prompt[shown]}
            </h2>
            {viewing && (
              <div
                className="flex flex-none items-center gap-1"
                onClick={(event) => event.stopPropagation()}
              >
                <span className="relative flex size-10 items-center justify-center">
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={onSelect}
                    aria-label={t('editor.select', { number })}
                    className="
                      peer size-5 cursor-pointer appearance-none rounded-md
                      border-[1.5px] border-control bg-surface
                      checked:border-accent-strong checked:bg-accent-strong
                    "
                  />
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className="
                      pointer-events-none absolute hidden size-5 text-white
                      peer-checked:block
                    "
                  >
                    <path d="m6.5 12.5 3.5 3.5 7.5-8" />
                  </svg>
                </span>
              </div>
            )}
          </div>
          <div className="flex items-stretch gap-3">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <p className="text-[15px]">
                <span className="font-medium">{t('editor.answer')}: </span>
                {question.answer[shown]}
              </p>
              {explanation !== '' && (
                <p className="text-sm text-muted">
                  <span className="font-medium">
                    {t('editor.explanation')}:{' '}
                  </span>
                  {explanation}
                </p>
              )}
              <SourceLink source={source} />
              {onlyOne && (
                <p className="text-[13px] text-muted">
                  {t('editor.onlyIn', { language: languageNames[shown] })}
                </p>
              )}
            </div>
            {viewing && (
              <div
                className="
                  flex flex-none flex-col items-center justify-between gap-4
                  self-stretch
                "
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  aria-label={t('editor.edit')}
                  title={t('editor.edit')}
                  onClick={() => setMode('edit')}
                  className={editIconButtonClass}
                >
                  <PencilIcon className="size-6" />
                </button>
                <button
                  type="button"
                  aria-label={t('editor.delete')}
                  title={t('editor.delete')}
                  onClick={(event) => {
                    event.stopPropagation();
                    onDelete();
                  }}
                  className={deleteIconButtonClass}
                >
                  <TrashCanIcon className="size-5.5" />
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </li>
  );
}
