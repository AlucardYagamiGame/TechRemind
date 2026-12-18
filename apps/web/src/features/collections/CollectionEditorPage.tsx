import { useState } from 'react';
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
import type { Language } from '../../lib/language.ts';
import { classes } from '../../lib/classes.ts';
import { pageColumnClass } from '../../lib/pageColumnClass.ts';
import { DeleteQuestionsDialog } from './DeleteQuestionsDialog.tsx';
import { EditableTitle } from './EditableTitle.tsx';
import { ImportPanel } from './ImportPanel.tsx';
import { ImportPrompt } from './ImportPrompt.tsx';
import { QuestionForm } from './QuestionForm.tsx';
import { QuestionItem } from './QuestionItem.tsx';
import type { Failure } from './useCollections.ts';
import { useCollectionEditor } from './useCollectionEditor.ts';

const actionClass = `
  flex min-h-12 min-w-40 items-center justify-center gap-2 px-5 text-base
  font-semibold whitespace-nowrap
`;

export function CollectionEditorPage({ id }: { id: string }) {
  const { t, language } = useI18n();
  const { state, retry, add, update, removeMany, rename, reload } =
    useCollectionEditor(id);
  const [adding, setAdding] = useState(false);
  const [pickedLanguage, setPickedLanguage] = useState<Language | null>(null);
  const [pasteChoice, setPasteChoice] = useState<boolean | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, setPending] = useState<string[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [deleteFailure, setDeleteFailure] = useState<Failure>(null);
  const pasteOpen =
    pasteChoice ?? (state.status === 'ready' && state.questions.length === 0);
  const existing =
    state.status === 'ready'
      ? selected.filter((questionId) =>
          state.questions.some((question) => question.id === questionId),
        )
      : [];

  function toggle(questionId: string) {
    setSelected((current) =>
      current.includes(questionId)
        ? current.filter((item) => item !== questionId)
        : [...current, questionId],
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

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="accentOutline"
                  aria-expanded={adding}
                  onClick={() => setAdding(!adding)}
                  className={actionClass}
                >
                  {t('editor.add')}
                  <ChevronDownIcon
                    className={classes(
                      'size-5 transition-transform duration-200',
                      adding && 'rotate-180',
                    )}
                  />
                </Button>
                <ImportPrompt
                  language={pickedLanguage ?? language}
                  className={actionClass}
                />
                <Button
                  variant="successOutline"
                  aria-expanded={pasteOpen}
                  onClick={() => setPasteChoice(!pasteOpen)}
                  className={actionClass}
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
                <Button
                  variant="danger"
                  disabled={existing.length === 0}
                  onClick={() => askDelete(existing)}
                  className="ml-auto flex items-center gap-2"
                >
                  <TrashCanIcon className="size-5" />
                  {t('editor.delete')}
                  {existing.length > 0 && ` (${existing.length})`}
                </Button>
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
                  <div className="rounded-2xl border border-line bg-surface p-4">
                    <QuestionForm
                      onSubmit={add}
                      onClose={() => setAdding(false)}
                      onLanguageChange={setPickedLanguage}
                    />
                  </div>
                )}

                {pasteOpen && (
                  <ImportPanel
                    collectionId={id}
                    actionClass={actionClass}
                    onImported={() => {
                      setPasteChoice(true);
                      void reload();
                    }}
                  />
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
      <AppFooter />
    </>
  );
}
