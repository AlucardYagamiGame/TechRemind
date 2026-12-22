import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImportResult } from '../../../../api/src/collections/import-service.ts';
import { Link } from 'react-router';
import { Alert } from '../../components/Alert.tsx';
import { AppFooter } from '../../components/AppFooter.tsx';
import { Button } from '../../components/Button.tsx';
import {
  ChevronDownIcon,
  ClipboardIcon,
  TrashCanIcon,
} from '../../components/icons.tsx';
import { useI18n } from '../../hooks/useI18n.ts';
import { classes } from '../../lib/classes.ts';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';
import { AddedToast } from './AddedToast.tsx';
import { DeleteQuestionsDialog } from './DeleteQuestionsDialog.tsx';
import { EditableTitle } from './EditableTitle.tsx';
import { ImportPanel } from './ImportPanel.tsx';
import { ImportPrompt } from './ImportPrompt.tsx';
import { QuestionForm } from './QuestionForm.tsx';
import { QuestionItem } from './QuestionItem.tsx';
import type { Failure } from './useCollections.ts';
import { useCollectionEditor } from './useCollectionEditor.ts';
import { maxAiTextLength } from './useImport.ts';

const actionClass = `
  flex min-h-12 min-w-40 items-center justify-center gap-2 px-5 text-base
  font-semibold whitespace-nowrap
`;

const toolbarClass = `
  max-[600px]:w-full max-[600px]:min-w-0 max-[600px]:gap-1.5 max-[600px]:px-2
`;

export function CollectionEditorPage({ id }: { id: string }) {
  const { t, language } = useI18n();
  const { state, retry, add, update, removeMany, rename, reload } =
    useCollectionEditor(id);
  const [adding, setAdding] = useState(false);
  const [pasteChoice, setPasteChoice] = useState<boolean | null>(null);
  const [incoming, setIncoming] = useState({ text: '', id: 0 });
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailure, setDeleteFailure] = useState<Failure>(null);
  const [toast, setToast] = useState<{
    id: number;
    title: string;
    detail?: string;
  } | null>(null);
  const closeToast = useCallback(() => setToast(null), []);
  const addRef = useRef<HTMLDivElement>(null);
  const pasteRef = useRef<HTMLDivElement>(null);
  const pasteOpen =
    pasteChoice ?? (state.status === 'ready' && state.questions.length === 0);
  const existing =
    state.status === 'ready'
      ? selected.filter((questionId) =>
          state.questions.some((question) => question.id === questionId),
        )
      : [];
  const allSelected =
    state.status === 'ready' &&
    state.questions.length > 0 &&
    existing.length === state.questions.length;

  useEffect(() => {
    if (adding) reveal(addRef.current);
  }, [adding]);

  useEffect(() => {
    if (pasteChoice) reveal(pasteRef.current);
  }, [pasteChoice]);

  async function pasteFromClipboard() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim() === '') return;
      setIncoming((current) => ({
        text: text.slice(0, maxAiTextLength),
        id: current.id + 1,
      }));
      setPasteChoice(true);
    } catch {
      return;
    }
  }

  function toggle(questionId: string) {
    setSelected((current) =>
      current.includes(questionId)
        ? current.filter((item) => item !== questionId)
        : [...current, questionId],
    );
  }

  function selectAll() {
    if (state.status !== 'ready') return;
    setSelected(
      allSelected ? [] : state.questions.map((question) => question.id),
    );
  }

  function askDelete(questionIds: string[]) {
    setDeleteFailure(null);
    setPending(questionIds);
  }

  async function confirmDelete() {
    setDeleting(true);
    const failure = await removeMany(pending);
    setDeleting(false);
    setDeleteFailure(failure);
    if (failure) return;
    setSelected((current) => current.filter((item) => !pending.includes(item)));
    setPending([]);
  }

  return (
    <>
      <main
        className={classes(
          `
            w-full flex-1 px-4 pt-5 pb-8
            min-[600px]:px-6 min-[600px]:pt-7
            min-[1024px]:px-8
            fit-screen:flex fit-screen:min-h-0 fit-screen:flex-col
          `,
          pageColumnClass,
        )}
      >
        <div
          className="
            flex max-w-180 flex-col gap-5
            min-[1024px]:max-w-none
            fit-screen:min-h-0 fit-screen:flex-1
          "
        >
          <Link
            to="/collections"
            className="w-fit text-sm font-semibold text-accent"
          >
            ← {t('collections.back')}
          </Link>

          {state.status === 'loading' && (
            <p role="status" className="text-muted">
              {t('editor.loading')}
            </p>
          )}

          {state.status === 'not_found' && (
            <Alert tone="info">{t('editor.notFound')}</Alert>
          )}

          {state.status === 'error' && (
            <div className="flex flex-col items-start gap-3">
              <Alert tone="error">{t('editor.error')}</Alert>
              <Button variant="danger" onClick={retry}>
                {t('editor.retry')}
              </Button>
            </div>
          )}

          {state.status === 'ready' && (
            <>
              <div className="flex flex-col gap-1.5">
                <EditableTitle
                  title={state.collection.title}
                  onRename={rename}
                />
                <p className="text-[15px] text-muted">
                  {t('collections.questions', {
                    count: state.questions.length,
                  })}
                </p>
              </div>

              <div
                className="
                  flex flex-wrap items-center gap-2
                  max-[600px]:grid max-[600px]:grid-cols-6 max-[600px]:gap-x-3
                  max-[600px]:gap-y-4
                "
              >
                <ImportPrompt
                  language={language}
                  topic={state.collection.title}
                  onCopy={() => setPasteChoice(true)}
                  className={classes(
                    actionClass,
                    `
                      max-[600px]:order-1 max-[600px]:col-span-6
                      max-[600px]:min-h-14 max-[600px]:px-6 max-[600px]:text-lg
                    `,
                  )}
                />
                <Button
                  variant="accentOutline"
                  aria-expanded={adding}
                  aria-label={t('editor.add')}
                  onClick={() => setAdding(!adding)}
                  className={classes(
                    actionClass,
                    toolbarClass,
                    'max-[600px]:order-2 max-[600px]:col-span-3',
                  )}
                >
                  {t('editor.addShort')}
                  <ChevronDownIcon
                    className={classes(
                      'size-5 transition-transform duration-200',
                      adding && 'rotate-180',
                    )}
                  />
                </Button>
                <Button
                  variant="successOutline"
                  aria-expanded={pasteOpen}
                  onClick={() => setPasteChoice(!pasteOpen)}
                  className={classes(
                    actionClass,
                    toolbarClass,
                    'max-[600px]:order-3 max-[600px]:col-span-3',
                  )}
                >
                  <ClipboardIcon className="size-5" />
                  {t('import.open')}
                  <ChevronDownIcon
                    className={classes(
                      'size-5 transition-transform duration-200',
                      pasteOpen && 'rotate-180',
                    )}
                  />
                </Button>
                <div
                  className={classes(
                    `
                      ml-auto flex items-center gap-2
                      max-[600px]:order-4 max-[600px]:col-span-6
                      max-[600px]:ml-0 max-[600px]:justify-self-end
                    `,
                    language === 'uk' && 'max-[600px]:w-full',
                  )}
                >
                  {language === 'uk' && pasteOpen && (
                    <Button
                      variant="successOutline"
                      onClick={() => void pasteFromClipboard()}
                      className="
                        mr-auto hidden min-h-12 px-6
                        max-[600px]:inline-flex max-[600px]:items-center
                      "
                    >
                      {t('import.pasteClipboard')}
                    </Button>
                  )}
                  <Button
                    variant="danger"
                    disabled={existing.length === 0}
                    onClick={() => askDelete(existing)}
                    className="
                      flex items-center gap-2
                      max-[600px]:min-h-12 max-[600px]:px-5
                      max-[600px]:text-base
                    "
                  >
                    <TrashCanIcon className="size-5" />
                    {t('editor.delete')}
                    {existing.length > 0 && ` (${existing.length})`}
                  </Button>
                  <Button
                    variant="secondary"
                    aria-pressed={allSelected}
                    disabled={state.questions.length === 0}
                    onClick={selectAll}
                    className="
                      min-h-11! px-5
                      max-[600px]:min-h-12! max-[600px]:text-base
                    "
                  >
                    {t('editor.selectAll')}
                  </Button>
                </div>
              </div>

              <div
                className="
                  flex flex-col gap-5
                  fit-screen:-mr-8 fit-screen:min-h-0 fit-screen:overflow-y-auto
                  fit-screen:py-0.5 fit-screen:pr-8 fit-screen:pl-0.5
                  fit-screen:[scrollbar-color:var(--color-line)_transparent]
                  fit-screen:[scrollbar-width:thin]
                "
              >
                {adding && (
                  <div
                    ref={addRef}
                    className="
                      scroll-mt-20 rounded-2xl
                      fit-screen:scroll-mt-4
                      border border-line bg-surface p-4
                    "
                  >
                    <QuestionForm
                      onSubmit={async (body) => {
                        const failure = await add(body);
                        if (!failure)
                          setToast({
                            id: Date.now(),
                            title: t('toast.questionAdded'),
                          });
                        return failure;
                      }}
                      onClose={() => setAdding(false)}
                    />
                  </div>
                )}

                {pasteOpen && (
                  <div
                    ref={pasteRef}
                    className="
                      scroll-mt-20
                      fit-screen:scroll-mt-4
                    "
                  >
                    <ImportPanel
                      key={incoming.id}
                      collectionId={id}
                      initialText={incoming.text}
                      actionClass={actionClass}
                      onImported={(result: ImportResult) => {
                        setPasteChoice(result.added === 0);
                        void reload();
                        if (result.added > 0)
                          setToast({
                            id: Date.now(),
                            title:
                              result.added === 1
                                ? t('toast.addedOne', {
                                    title: state.collection.title,
                                  })
                                : t('toast.added', {
                                    count: result.added,
                                    title: state.collection.title,
                                  }),
                            detail:
                              result.skipped.length > 0
                                ? t('toast.skipped', {
                                    count: result.skipped.length,
                                  })
                                : undefined,
                          });
                      }}
                    />
                  </div>
                )}

                {state.questions.length === 0 ? (
                  <div
                    className="
                      flex flex-col items-start gap-2 rounded-2xl border
                      border-dashed border-line p-6
                    "
                  >
                    <span className="text-[17px] font-semibold">
                      {t('editor.empty')}
                    </span>
                    <p className="text-sm text-muted">
                      {t('editor.emptyText')}
                    </p>
                  </div>
                ) : (
                  <>
                    <ul className="flex flex-col gap-3">
                      {state.questions.map((question, index) => (
                        <QuestionItem
                          key={question.id}
                          question={question}
                          number={index + 1}
                          selected={selected.includes(question.id)}
                          onSelect={() => toggle(question.id)}
                          onUpdate={(body) => update(question.id, body)}
                          onDelete={() => askDelete([question.id])}
                        />
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </main>
      <DeleteQuestionsDialog
        count={pending.length}
        busy={deleting}
        failure={deleteFailure}
        onConfirm={() => void confirmDelete()}
        onClose={() => setPending([])}
      />
      {toast && (
        <AddedToast
          key={toast.id}
          title={toast.title}
          detail={toast.detail}
          onClose={closeToast}
        />
      )}
      <AppFooter />
    </>
  );
}

function reveal(element: HTMLElement | null) {
  element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
