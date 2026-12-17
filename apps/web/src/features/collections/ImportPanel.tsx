import type { ChangeEvent } from 'react';
import type { ImportPreview } from '../../../../api/src/collections/import-service.ts';
import type { ParseErrorCode } from '../../../../api/src/domain/collection-text.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import type { MessageKey } from '../../i18n/en.ts';
import { ImportPrompt } from './ImportPrompt.tsx';
import { useImport } from './useImport.ts';

const errorKeys: Record<ParseErrorCode, MessageKey> = {
  missing_language: 'import.error.missing_language',
  unknown_language: 'import.error.unknown_language',
  invalid_character: 'import.error.invalid_character',
  text_outside_question: 'import.error.text_outside_question',
  empty_prompt: 'import.error.empty_prompt',
  empty_answer: 'import.error.empty_answer',
  prompt_too_long: 'import.error.prompt_too_long',
  answer_too_long: 'import.error.answer_too_long',
  explanation_too_long: 'import.error.explanation_too_long',
  unclosed_code_block: 'import.error.unclosed_code_block',
};

interface ImportPanelProps {
  collectionId: string;
  onImported: () => void;
  onClose: () => void;
}

export function ImportPanel({
  collectionId,
  onImported,
  onClose,
}: ImportPanelProps) {
  const { t } = useI18n();
  const { state, choose, confirm, reset } = useImport(collectionId, onImported);

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void choose(file);
  }

  const showPicker = state.status === 'idle' || state.status === 'failed';

  return (
    <section
      className="
        flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4
      "
    >
      <h2 className="text-[17px] font-semibold">{t('import.title')}</h2>

      {showPicker && (
        <>
          <p className="text-sm text-muted">{t('import.hint')}</p>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {t('import.file')}
            <input
              type="file"
              accept=".md,.txt,text/markdown,text/plain"
              onChange={pick}
              className="text-[15px] font-normal"
            />
          </label>
          <ImportPrompt />
        </>
      )}

      {state.status === 'failed' && <Alert tone="error">{t(state.key)}</Alert>}

      {state.status === 'busy' && (
        <p role="status" className="text-muted">
          {t('import.working')}
        </p>
      )}

      {state.status === 'preview' && (
        <PreviewResult
          preview={state.preview}
          onConfirm={() => void confirm()}
          onAnother={reset}
        />
      )}

      {state.status === 'done' && (
        <Alert tone="info">
          {t('import.done', {
            added: state.result.added,
            skipped: state.result.skipped.length,
          })}
        </Alert>
      )}

      <div>
        <Button variant="secondary" onClick={onClose}>
          {t('import.close')}
        </Button>
      </div>
    </section>
  );
}

function PreviewResult({
  preview,
  onConfirm,
  onAnother,
}: {
  preview: ImportPreview;
  onConfirm: () => void;
  onAnother: () => void;
}) {
  const { t } = useI18n();
  const count = (verdict: string) =>
    preview.items.filter((item) => item.verdict === verdict).length;
  const addable = count('ok');

  return (
    <div className="flex flex-col gap-3">
      {preview.language && (
        <p className="text-sm">
          {t('import.language', { language: preview.language.toUpperCase() })}
        </p>
      )}
      <p className="text-sm text-muted">
        {t('import.summary', {
          ok: addable,
          exact: count('exact'),
          repeated: count('repeated_in_file'),
        })}
      </p>

      {preview.errors.length > 0 && (
        <Alert tone="error">
          <span className="font-medium">{t('import.errorsTitle')}</span>
          <ul className="mt-1 list-disc pl-5">
            {preview.errors.map((error) => (
              <li key={`${error.line}-${error.code}`}>
                {t('import.line', {
                  line: error.line,
                  problem: t(errorKeys[error.code]),
                })}
              </li>
            ))}
          </ul>
        </Alert>
      )}

      <ul className="flex flex-col gap-2">
        {preview.items.map((item) => (
          <li
            key={item.line}
            className="
              flex flex-wrap items-baseline justify-between gap-2 text-sm
            "
          >
            <span>{item.prompt}</span>
            <span
              className={item.verdict === 'ok' ? 'text-accent' : 'text-muted'}
            >
              {t(`import.verdict.${item.verdict}`)}
            </span>
          </li>
        ))}
      </ul>

      <div className="flex gap-2">
        <Button
          disabled={preview.errors.length > 0 || addable === 0}
          onClick={onConfirm}
          className="min-h-11"
        >
          {t('import.add', { count: addable })}
        </Button>
        <Button variant="secondary" onClick={onAnother}>
          {t('import.another')}
        </Button>
      </div>
    </div>
  );
}
