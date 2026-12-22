import { useId, useState, type ChangeEvent } from 'react';
import type {
  ImportPreview,
  ImportResult,
} from '../../../../api/src/collections/import-service.ts';
import type { ParseErrorCode } from '../../../../api/src/domain/collection-text.ts';
import { Alert } from '../../components/Alert.tsx';
import { Button } from '../../components/Button.tsx';
import { UploadIcon } from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { classes } from '../../lib/classes.ts';
import type { MessageKey } from '../../i18n/en.ts';
import { DuplicatesDialog } from './DuplicatesDialog.tsx';
import { looksLikeQuestions, maxAiTextLength, useImport } from './useImport.ts';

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
  initialText?: string;
  actionClass: string;
  onImported: (result: ImportResult) => void;
}

export function ImportPanel({
  collectionId,
  initialText = '',
  actionClass,
  onImported,
}: ImportPanelProps) {
  const { t, language } = useI18n();
  const ukrainian = language === 'uk';
  const [pasted, setPasted] = useState(initialText);
  const pastedId = useId();
  const { state, choose, choosePasted, confirm, cleanWithAi, reset } =
    useImport(
      collectionId,
      (result) => {
        setPasted('');
        onImported(result);
      },
      setPasted,
    );

  function pick(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void choose(file);
  }

  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim() !== '') setPasted(text.slice(0, maxAiTextLength));
    } catch {
      return;
    }
  }

  const showPicker =
    state.status === 'idle' ||
    state.status === 'failed' ||
    state.status === 'done';

  return (
    <section
      className="
        flex flex-col gap-3 rounded-2xl border border-line bg-surface p-5
      "
    >
      {showPicker && (
        <>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={pastedId} className="text-[17px] font-semibold">
              {t('import.paste')}
            </label>
            <span
              aria-hidden="true"
              className={classes(
                `
                  hidden text-[13px] font-medium whitespace-nowrap text-muted
                  tabular-nums
                  min-[601px]:inline
                `,
                pasted.length === maxAiTextLength && 'text-warning',
              )}
            >
              {pasted.length} / {maxAiTextLength}
            </span>
            <button
              type="button"
              disabled={pasted === ''}
              onClick={() => setPasted('')}
              className="
                hidden cursor-pointer text-[15px] font-semibold text-accent
                hover:underline
                disabled:cursor-not-allowed disabled:opacity-50
                max-[600px]:inline
              "
            >
              {t('import.clear')}
            </button>
          </div>
          <textarea
            id={pastedId}
            value={pasted}
            maxLength={maxAiTextLength}
            placeholder={t('import.placeholder')}
            onChange={(event) => setPasted(event.target.value)}
            className="
              h-45 w-full resize-y rounded-xl border border-line bg-field p-4
              text-base text-ink
              focus:border-accent focus:ring-3 focus:ring-accent/25
              focus:outline-hidden
            "
          />
          <div
            className="
              flex justify-end text-muted
              min-[601px]:hidden
            "
          >
            <span
              aria-hidden="true"
              className={classes(
                'text-[13px] font-medium whitespace-nowrap tabular-nums',
                pasted.length === maxAiTextLength && 'text-warning',
              )}
            >
              {pasted.length} / {maxAiTextLength}
            </span>
          </div>
          <div
            className="
              flex flex-wrap items-center justify-between gap-2
              max-[600px]:gap-x-2 max-[600px]:gap-y-4
            "
          >
            <label
              className={classes(
                `
                  relative cursor-pointer rounded-full border border-line
                  bg-field text-ink
                  hover:border-control hover:bg-raised
                  has-focus-visible:outline-2 has-focus-visible:outline-accent
                `,
                actionClass,
                'max-[600px]:shrink-0',
                ukrainian && 'max-[600px]:mx-auto',
              )}
            >
              <UploadIcon className="size-5" />
              {t('import.file')}
              <input
                type="file"
                accept=".md,.txt,text/markdown,text/plain"
                onChange={pick}
                className="sr-only"
              />
            </label>
            <Button
              variant="secondary"
              disabled={pasted === ''}
              onClick={() => setPasted('')}
              className={classes(
                actionClass,
                `
                  min-w-0! px-6
                  max-[600px]:hidden
                `,
              )}
            >
              {t('import.clear')}
            </Button>
            <Button
              variant="successOutline"
              onClick={() => void pasteFromClipboard()}
              className={classes(
                actionClass,
                `
                  mr-auto min-w-0! px-6
                  max-[600px]:mr-0 max-[600px]:ml-auto max-[600px]:shrink-0
                  max-[600px]:px-5
                  ${ukrainian ? 'max-[600px]:hidden' : ''}
                `,
              )}
            >
              {t('import.pasteClipboard')}
            </Button>
            <Button
              variant="success"
              disabled={pasted.trim() === ''}
              onClick={() => void choosePasted(pasted)}
              className={classes(
                actionClass,
                `
                  max-[600px]:order-first max-[600px]:min-h-14
                  max-[600px]:w-full max-[600px]:text-lg
                `,
              )}
            >
              {t('import.check')}
            </Button>
          </div>
        </>
      )}

      {state.status === 'failed' && <Alert tone="error">{t(state.key)}</Alert>}

      {state.status === 'busy' && (
        <p role="status" className="text-muted">
          {t('import.working')}
        </p>
      )}

      {state.status === 'cleaning' && (
        <p role="status" className="text-muted">
          {t('import.ai.working')}
        </p>
      )}

      {state.status === 'preview' && (
        <PreviewResult
          preview={state.preview}
          cleaned={state.cleaned}
          droppedCount={state.droppedCount}
          tooLong={state.content.length > maxAiTextLength}
          canClean={looksLikeQuestions(state.content)}
          onClean={() => void cleanWithAi()}
          onConfirm={(includeDuplicates) => void confirm(includeDuplicates)}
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
    </section>
  );
}

function PreviewResult({
  preview,
  cleaned,
  droppedCount,
  tooLong,
  canClean,
  onClean,
  onConfirm,
  onAnother,
}: {
  preview: ImportPreview;
  cleaned: boolean;
  droppedCount: number;
  tooLong: boolean;
  canClean: boolean;
  onClean: () => void;
  onConfirm: (includeDuplicates: boolean) => void;
  onAnother: () => void;
}) {
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const count = (verdict: string) =>
    preview.items.filter((item) => item.verdict === verdict).length;
  const addable = count('ok');
  const total = preview.items.length;
  const needsFix = preview.errors.length > 0 || total === 0;

  function add() {
    if (addable === total) onConfirm(false);
    else setAsking(true);
  }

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

      {cleaned && (
        <Alert tone="info">
          {t('import.ai.done')}
          {droppedCount > 0 &&
            ` ${t('import.ai.dropped', { count: droppedCount })}`}
        </Alert>
      )}

      {needsFix && !cleaned && canClean && (
        <div className="flex flex-col items-start gap-2">
          {!tooLong ? (
            <>
              <Button
                variant="accentOutline"
                onClick={onClean}
                className="px-5"
              >
                {t('import.ai.fix')}
              </Button>
              <p className="text-sm text-muted">{t('import.ai.note')}</p>
            </>
          ) : (
            <p className="text-sm text-muted">
              {t('import.ai.tooLong', { max: maxAiTextLength })}
            </p>
          )}
        </div>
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
          disabled={preview.errors.length > 0 || total === 0}
          onClick={add}
          className="min-h-11"
        >
          {t('import.add', { count: addable })}
        </Button>
        <Button variant="secondary" onClick={onAnother}>
          {t('import.another')}
        </Button>
      </div>

      <DuplicatesDialog
        open={asking}
        total={total}
        fresh={addable}
        onAll={() => {
          setAsking(false);
          onConfirm(true);
        }}
        onFresh={() => {
          setAsking(false);
          onConfirm(false);
        }}
        onClose={() => setAsking(false)}
      />
    </div>
  );
}
