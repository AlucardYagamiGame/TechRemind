import { useState } from 'react';
import type { QuestionDto } from '../../../../api/src/collections/question-service.ts';
import type { QuestionBody } from '../../../../api/src/collections/schemas.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { errorKey } from '../../i18n/errors.ts';
import type { Language } from '../../lib/language.ts';
import { QuestionForm } from './QuestionForm.tsx';
import type { Failure } from './useCollections.ts';

const languageNames: Record<Language, string> = {
  uk: 'Українська',
  en: 'English',
};

interface QuestionItemProps {
  question: QuestionDto;
  onUpdate: (body: QuestionBody) => Promise<Failure>;
  onDelete: () => Promise<Failure>;
}

type Mode = 'view' | 'edit' | 'delete';

export function QuestionItem({
  question,
  onUpdate,
  onDelete,
}: QuestionItemProps) {
  const { t, language } = useI18n();
  const [mode, setMode] = useState<Mode>('view');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure>(null);
  const other: Language = language === 'uk' ? 'en' : 'uk';
  const shown = question.prompt[language] !== '' ? language : other;
  const onlyOne =
    question.prompt[language] === '' || question.prompt[other] === '';

  function open(next: Mode) {
    setFailure(null);
    setMode(next);
  }

  async function confirmDelete() {
    setBusy(true);
    const result = await onDelete();
    setBusy(false);
    setFailure(result);
  }

  return (
    <li
      className="
        flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4
      "
    >
      {mode === 'edit' ? (
        <QuestionForm
          question={question}
          onSubmit={onUpdate}
          onClose={() => open('view')}
        />
      ) : (
        <>
          <h2 className="text-[17px] font-semibold">
            {question.prompt[shown]}
          </h2>
          <p className="text-[15px]">
            <span className="font-medium">{t('editor.answer')}: </span>
            {question.answer[shown]}
          </p>
          {question.explanation[shown] !== '' && (
            <p className="text-sm text-muted">
              <span className="font-medium">{t('editor.explanation')}: </span>
              {question.explanation[shown]}
            </p>
          )}
          {onlyOne && (
            <p className="text-[13px] text-muted">
              {t('editor.onlyIn', { language: languageNames[shown] })}
            </p>
          )}
          {mode === 'view' && (
            <div className="flex gap-2 pt-1">
              <Button variant="secondary" onClick={() => open('edit')}>
                {t('editor.edit')}
              </Button>
              <Button variant="danger" onClick={() => open('delete')}>
                {t('editor.delete')}
              </Button>
            </div>
          )}
        </>
      )}

      {mode === 'delete' && (
        <div className="flex flex-col gap-3">
          <p className="text-sm">{t('editor.deleteConfirm')}</p>
          <div className="flex gap-2">
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => void confirmDelete()}
            >
              {t('editor.deleteYes')}
            </Button>
            <Button variant="secondary" onClick={() => open('view')}>
              {t('editor.cancel')}
            </Button>
          </div>
        </div>
      )}

      {failure && <Alert tone="error">{t(errorKey(failure))}</Alert>}
    </li>
  );
}
