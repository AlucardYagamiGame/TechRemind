import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../App.tsx';

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const empty = { uk: '', en: '' };

const both = {
  id: 'q-1',
  prompt: { uk: 'Що таке замикання?', en: 'What is a closure?' },
  answer: { uk: 'Функція зі своєю областю.', en: 'A function with its scope.' },
  explanation: { uk: 'Область видимості', en: 'Scope' },
};

const englishOnly = {
  id: 'q-2',
  prompt: { uk: '', en: 'What is a promise?' },
  answer: { uk: '', en: 'A future value.' },
  explanation: empty,
};

const saved = {
  id: 'c-1',
  title: 'JS notes',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-02T10:00:00.000Z',
};

function renderEditor({
  role = 'admin',
  language = 'en',
  collectionStatus = 200,
  questionsStatus = 200,
  questions = [both, englishOnly],
  write = () => json(404, {}),
}: {
  role?: 'admin' | 'user' | null;
  language?: 'en' | 'uk';
  collectionStatus?: number;
  questionsStatus?: number;
  questions?: unknown[];
  write?: (method: string, path: string, body: unknown) => Response;
} = {}) {
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue([language]);
  const fetchMock = vi.fn((path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (method !== 'GET')
      return Promise.resolve(
        write(
          method,
          path,
          init?.body ? JSON.parse(init.body as string) : undefined,
        ),
      );
    if (path === '/api/auth/me')
      return Promise.resolve(
        role
          ? json(200, { user: { email: 'a@example.com', role } })
          : json(401, { error: { code: 'unauthorized', message: 'x' } }),
      );
    if (path === '/api/topics')
      return Promise.resolve(json(200, { topics: [] }));
    if (path === '/api/collections/c-1')
      return Promise.resolve(
        collectionStatus === 200
          ? json(200, { collection: saved })
          : json(collectionStatus, {
              error: { code: 'not_found', message: 'x' },
            }),
      );
    if (path === '/api/collections/c-1/questions')
      return Promise.resolve(
        questionsStatus === 200
          ? json(200, { questions })
          : json(questionsStatus, { error: { code: 'internal_error' } }),
      );
    return Promise.resolve(json(404, {}));
  });
  vi.stubGlobal('fetch', fetchMock);
  render(
    <MemoryRouter initialEntries={['/collections/c-1']}>
      <App />
    </MemoryRouter>,
  );
  return fetchMock;
}

const asked = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls
    .map(([path]) => String(path))
    .filter((path) => path.startsWith('/api/collections'));

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => undefined,
  });
});

describe('Collection editor', () => {
  it('shows the title, the count and the Questions in the interface language', async () => {
    renderEditor();

    expect(
      await screen.findByRole('heading', { level: 1, name: 'JS notes' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Questions: 2')).toBeInTheDocument();
    expect(screen.getByText('What is a closure?')).toBeInTheDocument();
    expect(screen.getByText('A function with its scope.')).toBeInTheDocument();
    expect(screen.getByText('Scope')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← My topics' })).toHaveAttribute(
      'href',
      '/collections',
    );
  });

  it('shows the Ukrainian text when the interface is Ukrainian', async () => {
    renderEditor({ language: 'uk' });
    expect(await screen.findByText('Що таке замикання?')).toBeInTheDocument();
    expect(screen.getByText('Функція зі своєю областю.')).toBeInTheDocument();
  });

  it('falls back to the other language and says so', async () => {
    renderEditor({ language: 'uk' });

    const fallback = (await screen.findByText('What is a promise?')).closest(
      'li',
    );

    expect(fallback).toHaveTextContent('A future value.');
    expect(fallback).toHaveTextContent('Лише мовою: English');
    expect(
      screen.getByText('Що таке замикання?').closest('li'),
    ).not.toHaveTextContent('Лише мовою');
  });

  it('shows no explanation line when there is none', async () => {
    renderEditor({ questions: [englishOnly] });
    const item = (await screen.findByText('What is a promise?')).closest('li');
    expect(item).not.toHaveTextContent('Explanation');
  });

  it('shows the empty state', async () => {
    renderEditor({ questions: [] });
    expect(await screen.findByText('No questions yet')).toBeInTheDocument();
    expect(screen.getByText('Questions: 0')).toBeInTheDocument();
  });

  it('says the Collection was not found and shows no Questions', async () => {
    renderEditor({ collectionStatus: 404, questionsStatus: 404 });
    expect(
      await screen.findByText('This topic was not found.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('shows an error and loads both again on retry', async () => {
    const fetchMock = renderEditor({ questionsStatus: 500 });

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(asked(fetchMock)).toHaveLength(4);
  });

  it.each([['a Guest', null]])(
    'sends %s away without asking for the Collection',
    async (_name, role) => {
      const fetchMock = renderEditor({ role });

      expect(
        await screen.findByRole('heading', { level: 1 }),
      ).not.toHaveTextContent('JS notes');
      expect(asked(fetchMock)).toHaveLength(0);
    },
  );
});

const created = {
  id: 'q-3',
  prompt: { uk: '', en: 'What is hoisting?' },
  answer: { uk: '', en: 'Declarations move up.' },
  explanation: empty,
};

const conflict = (code: string) => () =>
  json(409, { error: { code, message: 'x' } });

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

const save = () =>
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));

const itemOf = async (text: string) =>
  (await screen.findByText(text)).closest('li') as HTMLElement;

const writes = (fetchMock: ReturnType<typeof vi.fn>, method: string) =>
  fetchMock.mock.calls.filter(
    ([, init]) => (init as RequestInit | undefined)?.method === method,
  );

const pickLanguage = (name: string) =>
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Language' })).getByRole('radio', {
      name,
    }),
  );

describe('adding a Question', () => {
  const open = async () => {
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add question' }),
    );
    pickLanguage('English');
  };

  it('starts a new Question in English', async () => {
    renderEditor({ language: 'uk' });
    fireEvent.click(
      await screen.findByRole('button', { name: 'Додати питання' }),
    );

    expect(screen.getByRole('radio', { name: 'Англійська' })).toBeChecked();
    expect(screen.getByLabelText('Питання (англійською)')).toBeInTheDocument();
  });

  it('adds an English-only Question to the list', async () => {
    const fetchMock = renderEditor({
      write: () => json(201, { question: created }),
    });
    await open();

    fill('Question (English)', ' What is hoisting? ');
    fill('Answer (English)', 'Declarations move up.');
    fill('Explanation (English)', 'Only the declarations.');
    save();

    expect(await screen.findByText('Questions: 3')).toBeInTheDocument();
    expect(screen.getByText('Declarations move up.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add question' }),
    ).toBeInTheDocument();
    expect(writes(fetchMock, 'POST')[0]).toEqual([
      '/api/collections/c-1/questions',
      expect.objectContaining({
        body: JSON.stringify({
          prompt: { uk: '', en: ' What is hoisting? ' },
          answer: { uk: '', en: 'Declarations move up.' },
          explanation: { uk: '', en: 'Only the declarations.' },
        }),
      }),
    ]);
  });

  it.each([
    ['nothing filled in', []],
    ['a question without an answer', [['Question (English)', 'Q']]],
    ['an answer without a question', [['Answer (English)', 'A']]],
    [
      'a question and an answer without an explanation',
      [
        ['Question (English)', 'Q'],
        ['Answer (English)', 'A'],
      ],
    ],
  ])('does not allow saving %s', async (_name, entries) => {
    const fetchMock = renderEditor();
    await open();

    for (const [label, value] of entries as [string, string][])
      fill(label, value);

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    save();
    expect(writes(fetchMock, 'POST')).toHaveLength(0);
  });

  it('closes the form on cancel without a request', async () => {
    const fetchMock = renderEditor();
    await open();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(
      screen.getByRole('button', { name: 'Add question' }),
    ).toBeInTheDocument();
    expect(writes(fetchMock, 'POST')).toHaveLength(0);
  });

  it('saves the Source as the last line of the explanation', async () => {
    const fetchMock = renderEditor({
      write: () => json(201, { question: both }),
    });
    await open();

    fill('Question (English)', 'Q');
    fill('Answer (English)', 'A');
    fill('Explanation (English)', 'E');
    fill('Source (optional)', ' https://developer.mozilla.org/docs ');
    save();

    await vi.waitFor(() => expect(writes(fetchMock, 'POST')).toHaveLength(1));
    expect(
      JSON.parse(String(writes(fetchMock, 'POST')[0]?.[1]?.body)).explanation,
    ).toEqual({ uk: '', en: 'E\nSource: https://developer.mozilla.org/docs' });
  });

  it('saves generated as the Source', async () => {
    const fetchMock = renderEditor({
      write: () => json(201, { question: both }),
    });
    await open();

    fill('Question (English)', 'Q');
    fill('Answer (English)', 'A');
    fill('Explanation (English)', 'E');
    fill('Source (optional)', 'generated');
    save();

    await vi.waitFor(() => expect(writes(fetchMock, 'POST')).toHaveLength(1));
    expect(
      JSON.parse(String(writes(fetchMock, 'POST')[0]?.[1]?.body)).explanation,
    ).toEqual({ uk: '', en: 'E\nSource: generated' });
  });

  it('does not allow saving a Source that is not an http or https link', async () => {
    renderEditor();
    await open();

    fill('Question (English)', 'Q');
    fill('Answer (English)', 'A');
    fill('Explanation (English)', 'E');
    fill('Source (optional)', 'javascript:alert(1)');

    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it.each([
    ['duplicate_question', 'already have a question with this text'],
    ['limit_reached', 'reached the limit'],
  ])('explains %s and keeps the form', async (code, text) => {
    renderEditor({ write: conflict(code) });
    await open();

    fill('Question (English)', 'What is a closure?');
    fill('Answer (English)', 'A');
    fill('Explanation (English)', 'E');
    save();

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.getByLabelText('Question (English)')).toHaveValue(
      'What is a closure?',
    );
    expect(screen.getByText('Questions: 2')).toBeInTheDocument();
  });
});

describe('editing a Question', () => {
  it('shows the saved Source in its own field, not in the explanation', async () => {
    renderEditor({
      questions: [
        {
          ...englishOnly,
          explanation: {
            uk: '',
            en: 'Settles once.\nSource: https://example.org/promise',
          },
        },
      ],
    });
    const item = await itemOf('What is a promise?');

    fireEvent.click(within(item).getByRole('button', { name: 'Edit' }));

    expect(screen.getByLabelText('Explanation (English)')).toHaveValue(
      'Settles once.',
    );
    expect(screen.getByLabelText('Source (optional)')).toHaveValue(
      'https://example.org/promise',
    );
  });

  const updated = {
    ...englishOnly,
    prompt: { uk: 'Що таке проміс?', en: 'What is a promise?' },
    answer: { uk: 'Майбутнє значення.', en: 'A future value.' },
  };

  it('shows the saved texts and adds the second language', async () => {
    const fetchMock = renderEditor({
      write: () => json(200, { question: updated }),
    });
    const item = await itemOf('What is a promise?');

    fireEvent.click(within(item).getByRole('button', { name: 'Edit' }));
    expect(screen.getByLabelText('Question (English)')).toHaveValue(
      'What is a promise?',
    );
    pickLanguage('Ukrainian');
    fill('Question (Ukrainian)', 'Що таке проміс?');
    fill('Answer (Ukrainian)', 'Майбутнє значення.');
    fill('Explanation (Ukrainian)', 'Пояснення.');
    save();

    await vi.waitFor(() =>
      expect(screen.queryByText('Only in English')).not.toBeInTheDocument(),
    );
    expect(writes(fetchMock, 'PUT')[0]?.[0]).toBe(
      '/api/collections/c-1/questions/q-2',
    );
  });

  it('keeps the form open and explains a duplicate', async () => {
    renderEditor({ write: conflict('duplicate_question') });
    const item = await itemOf('What is a promise?');

    fireEvent.click(within(item).getByRole('button', { name: 'Edit' }));
    fill('Question (English)', 'What is a closure?');
    fill('Explanation (English)', 'E');
    save();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'already have a question',
    );
    expect(screen.getByLabelText('Question (English)')).toBeInTheDocument();
  });

  it('closes the form on cancel without a request', async () => {
    const fetchMock = renderEditor();
    const item = await itemOf('What is a promise?');

    fireEvent.click(within(item).getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByText('What is a promise?')).toBeInTheDocument();
    expect(writes(fetchMock, 'PUT')).toHaveLength(0);
  });
});

describe('deleting a Question', () => {
  it('asks first, then removes it', async () => {
    const fetchMock = renderEditor({
      write: () => new Response(null, { status: 204 }),
    });
    const item = await itemOf('What is a promise?');

    fireEvent.click(within(item).getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'Questions to delete: 1.',
    );
    expect(writes(fetchMock, 'DELETE')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    await vi.waitFor(() =>
      expect(screen.queryByText('What is a promise?')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Questions: 1')).toBeInTheDocument();
    expect(writes(fetchMock, 'DELETE')[0]?.[0]).toBe(
      '/api/collections/c-1/questions/q-2',
    );
  });

  it('keeps the Question on cancel', async () => {
    const fetchMock = renderEditor();
    const item = await itemOf('What is a promise?');

    fireEvent.click(within(item).getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.getByText('What is a promise?')).toBeInTheDocument();
    expect(writes(fetchMock, 'DELETE')).toHaveLength(0);
  });

  it('selects every Question with All and deletes them together', async () => {
    renderEditor();
    const all = await screen.findByRole('button', { name: 'All' });

    fireEvent.click(all);

    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('checkbox', { name: 'Select question 1' }),
    ).toBeChecked();
    expect(
      screen.getByRole('checkbox', { name: 'Select question 2' }),
    ).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Delete (2)' }));
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'Questions to delete: 2.',
    );
  });

  it('clears the selection when All is pressed again', async () => {
    renderEditor();
    const all = await screen.findByRole('button', { name: 'All' });

    fireEvent.click(all);
    fireEvent.click(all);

    expect(all).toHaveAttribute('aria-pressed', 'false');
    expect(
      screen.getByRole('checkbox', { name: 'Select question 1' }),
    ).not.toBeChecked();
    expect(
      screen.queryByRole('button', { name: 'Delete (2)' }),
    ).not.toBeInTheDocument();
  });

  it('shows an error and keeps the Question when deleting fails', async () => {
    renderEditor({
      write: () =>
        json(500, { error: { code: 'internal_error', message: 'x' } }),
    });
    const item = await itemOf('What is a promise?');

    fireEvent.click(within(item).getByRole('button', { name: 'Delete' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong',
    );
    expect(screen.getByText('What is a promise?')).toBeInTheDocument();
  });
});

const fileOf = (content: string, name = 'questions.md') =>
  new File([content], name, { type: 'text/markdown' });

const chooseFile = async (file: File) => {
  fireEvent.click(await screen.findByRole('button', { name: 'Paste' }));
  fireEvent.change(screen.getByLabelText('Upload .md or .txt file'), {
    target: { files: [file] },
  });
};

const previewOf = (
  items: { line: number; prompt: string; verdict: string }[],
  errors: { line: number; code: string }[] = [],
) => ({
  language: 'en',
  items: items.map((item) => ({ answer: 'A', explanation: '', ...item })),
  errors,
});

const importWrite =
  (preview: unknown, result: unknown = { added: 1, skipped: [] }) =>
  (_method: string, path: string) =>
    path.endsWith('/import/preview') ? json(200, preview) : json(200, result);

describe('importing from a file', () => {
  it('fills the text box from the clipboard', async () => {
    renderEditor();
    vi.stubGlobal('navigator', {
      ...navigator,
      clipboard: { readText: () => Promise.resolve('## What is a promise?') },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Paste' }));

    fireEvent.click(screen.getAllByRole('button', { name: 'Paste' })[1]);

    expect(await screen.findByLabelText('Paste text questions')).toHaveValue(
      '## What is a promise?',
    );
  });

  it('shows what the file contains before anything is saved', async () => {
    const fetchMock = renderEditor({
      write: importWrite(
        previewOf([
          { line: 3, prompt: 'What is hoisting?', verdict: 'ok' },
          { line: 7, prompt: 'What is a closure?', verdict: 'exact' },
          {
            line: 11,
            prompt: 'What is hoisting?',
            verdict: 'repeated_in_file',
          },
        ]),
      ),
    });

    await chooseFile(fileOf('lang: en\n\n## What is hoisting?\nA\n'));

    expect(
      await screen.findByText('Language of the file: EN'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('New: 1 · Already yours: 1 · Repeated in the file: 1'),
    ).toBeInTheDocument();
    expect(screen.getByText('Already yours')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add 1 questions' }),
    ).toBeEnabled();
    expect(
      screen.queryByRole('button', { name: 'Fix the format with AI' }),
    ).not.toBeInTheDocument();
    expect(writes(fetchMock, 'POST')).toHaveLength(1);
    expect(writes(fetchMock, 'POST')[0]?.[0]).toBe(
      '/api/collections/c-1/import/preview',
    );
  });

  it('adds the questions, reloads the list and says how many were added', async () => {
    const fetchMock = renderEditor({
      write: importWrite(
        previewOf([{ line: 3, prompt: 'What is hoisting?', verdict: 'ok' }]),
        { added: 1, skipped: [{ line: 7, reason: 'exact' }] },
      ),
    });
    await chooseFile(fileOf('lang: en\n\n## What is hoisting?\nA\n'));

    fireEvent.click(
      await screen.findByRole('button', { name: 'Add 1 questions' }),
    );

    expect(
      await screen.findByText('Added: 1. Skipped: 1.'),
    ).toBeInTheDocument();
    expect(writes(fetchMock, 'POST')[1]).toEqual([
      '/api/collections/c-1/import/confirm',
      expect.objectContaining({
        body: JSON.stringify({
          content: 'lang: en\n\n## What is hoisting?\nA\n',
          includeDuplicates: false,
        }),
      }),
    ]);
    const lists = asked(fetchMock).filter((path) =>
      path.endsWith('/questions'),
    );
    expect(lists).toHaveLength(2);
  });

  it('lists the format errors with their lines and does not allow adding', async () => {
    renderEditor({
      write: importWrite(
        previewOf(
          [{ line: 3, prompt: 'Fine', verdict: 'ok' }],
          [
            { line: 6, code: 'empty_answer' },
            { line: 9, code: 'unclosed_code_block' },
          ],
        ),
      ),
    });
    await chooseFile(fileOf('x'));

    expect(
      await screen.findByText('Line 6: the question has no answer'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Line 9: a code block is not closed'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Add 1 questions' }),
    ).toBeDisabled();
  });

  it('offers only Yes when nothing is new', async () => {
    renderEditor({
      write: importWrite(
        previewOf([
          { line: 3, prompt: 'What is a closure?', verdict: 'exact' },
        ]),
      ),
    });
    await chooseFile(fileOf('x'));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add 0 questions' }),
    );

    const dialog = screen.getByRole('dialog', { name: 'Add with duplicates?' });
    expect(within(dialog).getByRole('button', { name: 'No' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Yes' })).toBeEnabled();
  });

  describe('when the file has Duplicates', () => {
    const withDuplicates = previewOf([
      { line: 3, prompt: 'What is hoisting?', verdict: 'ok' },
      { line: 7, prompt: 'What is a closure?', verdict: 'exact' },
      { line: 11, prompt: 'What is hoisting?', verdict: 'repeated_in_file' },
    ]);
    const confirms = (fetchMock: ReturnType<typeof renderEditor>) =>
      writes(fetchMock, 'POST').filter(([path]) =>
        String(path).endsWith('/import/confirm'),
      );
    const openDialog = async () => {
      await chooseFile(fileOf('lang: en\n\n## What is hoisting?\nA\n'));
      fireEvent.click(
        await screen.findByRole('button', { name: 'Add 1 questions' }),
      );
      return screen.getByRole('dialog', { name: 'Add with duplicates?' });
    };

    it('adds the Duplicates too after Yes', async () => {
      const fetchMock = renderEditor({
        write: importWrite(withDuplicates, { added: 3, skipped: [] }),
      });
      fireEvent.click(
        within(await openDialog()).getByRole('button', { name: 'Yes' }),
      );

      expect(
        await screen.findByText('Added: 3. Skipped: 0.'),
      ).toBeInTheDocument();
      expect(confirms(fetchMock)[0]?.[1]).toEqual(
        expect.objectContaining({
          body: JSON.stringify({
            content: 'lang: en\n\n## What is hoisting?\nA\n',
            includeDuplicates: true,
          }),
        }),
      );
    });

    it('adds only the new questions after No', async () => {
      const fetchMock = renderEditor({ write: importWrite(withDuplicates) });
      fireEvent.click(
        within(await openDialog()).getByRole('button', { name: 'No' }),
      );

      expect(await screen.findByText(/Added: 1\./)).toBeInTheDocument();
      expect(confirms(fetchMock)[0]?.[1]).toEqual(
        expect.objectContaining({
          body: JSON.stringify({
            content: 'lang: en\n\n## What is hoisting?\nA\n',
            includeDuplicates: false,
          }),
        }),
      );
    });

    it('adds nothing after Cancel and keeps the preview', async () => {
      const fetchMock = renderEditor({ write: importWrite(withDuplicates) });
      fireEvent.click(
        within(await openDialog()).getByRole('button', { name: 'Cancel' }),
      );

      expect(
        screen.queryByRole('dialog', { name: 'Add with duplicates?' }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Add 1 questions' }),
      ).toBeInTheDocument();
      expect(confirms(fetchMock)).toHaveLength(0);
    });
  });

  it('lets the Admin choose another file', async () => {
    renderEditor({
      write: importWrite(
        previewOf([{ line: 3, prompt: 'One', verdict: 'ok' }]),
      ),
    });
    await chooseFile(fileOf('x'));

    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(
      screen.getByLabelText('Upload .md or .txt file'),
    ).toBeInTheDocument();
  });

  it('refuses a file over 100 kB without a request', async () => {
    const fetchMock = renderEditor();
    await chooseFile(fileOf('a'.repeat(100_001)));

    expect(await screen.findByRole('alert')).toHaveTextContent('too large');
    expect(writes(fetchMock, 'POST')).toHaveLength(0);
  });

  it.each([
    ['limit_reached', 'reached the limit'],
    ['internal_error', 'Something went wrong'],
  ])('explains %s from the preview', async (code, text) => {
    renderEditor({ write: () => json(409, { error: { code, message: 'x' } }) });
    await chooseFile(fileOf('x'));
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(
      screen.getByLabelText('Upload .md or .txt file'),
    ).toBeInTheDocument();
  });

  it.each([['Add question'], ['Paste']])(
    'moves to the form opened by %s',
    async (name) => {
      const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
      renderEditor();
      fireEvent.click(await screen.findByRole('button', { name }));

      expect(scroll).toHaveBeenCalledWith({
        behavior: 'smooth',
        block: 'start',
      });
    },
  );

  it('closes the panel with the Paste button', async () => {
    renderEditor();
    const paste = await screen.findByRole('button', { name: 'Paste' });
    expect(paste).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(paste);
    expect(paste).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Paste text questions')).toBeInTheDocument();

    fireEvent.click(paste);
    expect(
      screen.queryByLabelText('Paste text questions'),
    ).not.toBeInTheDocument();
  });

  it('opens the paste area by itself while the topic has no questions', async () => {
    renderEditor({ questions: [] });
    expect(
      await screen.findByLabelText('Paste text questions'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Paste', expanded: true }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Copy prompt for AI' }),
    ).toBeInTheDocument();
  });
});

describe('the prompt for AI', () => {
  it('follows the interface language, not the language picked in the form', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    renderEditor();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add question' }),
    );
    pickLanguage('Ukrainian');

    fireEvent.click(screen.getByRole('button', { name: 'Copy prompt for AI' }));

    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const prompt = String((writeText.mock.calls[0] as unknown[])[0]);
    expect(prompt).toContain('lang: en');
  });

  it('names the topic and the difficulty', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    renderEditor();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Copy prompt for AI' }),
    );

    await vi.waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    const prompt = String((writeText.mock.calls[0] as unknown[])[0]);
    expect(prompt).toContain(
      '* Topic: [JS notes]\n* Difficulty: [Strong Junior / Middle]\n* Number of questions',
    );
  });
});

const pasteText = async (text: string) => {
  fireEvent.click(await screen.findByRole('button', { name: 'Paste' }));
  fireEvent.change(screen.getByLabelText('Paste text questions'), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Load questions' }));
};

describe('importing pasted text', () => {
  it('clears the pasted text with Clear', async () => {
    renderEditor();
    fireEvent.click(await screen.findByRole('button', { name: 'Paste' }));
    const area = screen.getByLabelText('Paste text questions');
    fireEvent.change(area, { target: { value: 'lang: en' } });
    const clear = screen.getAllByRole('button', { name: 'Clear' });
    expect(clear).toHaveLength(2);
    fireEvent.click(clear[0] as HTMLElement);
    expect(area).toHaveValue('');
    for (const button of clear) expect(button).toBeDisabled();
  });

  it('previews the pasted text and adds it after confirming', async () => {
    const fetchMock = renderEditor({
      write: importWrite(
        previewOf([{ line: 3, prompt: 'What is hoisting?', verdict: 'ok' }]),
      ),
    });
    const text = 'lang: en\n\n## What is hoisting?\nA\n';

    await pasteText(text);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add 1 questions' }),
    );

    expect(
      await screen.findByText('Added: 1. Skipped: 0.'),
    ).toBeInTheDocument();
    expect(writes(fetchMock, 'POST')).toEqual([
      [
        '/api/collections/c-1/import/preview',
        expect.objectContaining({ body: JSON.stringify({ content: text }) }),
      ],
      [
        '/api/collections/c-1/import/confirm',
        expect.objectContaining({
          body: JSON.stringify({ content: text, includeDuplicates: false }),
        }),
      ],
    ]);
  });

  it('refuses text that does not look like questions without a request', async () => {
    const fetchMock = renderEditor();
    await pasteText('sdfdsfewefwf');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This does not look like questions',
    );
    expect(writes(fetchMock, 'POST')).toHaveLength(0);
  });

  it('does not allow checking empty or blank text', async () => {
    renderEditor();
    fireEvent.click(await screen.findByRole('button', { name: 'Paste' }));
    const check = screen.getByRole('button', { name: 'Load questions' });
    expect(check).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Paste text questions'), {
      target: { value: '  \n ' },
    });
    expect(check).toBeDisabled();
  });

  it('takes at most 30000 characters and counts them', async () => {
    renderEditor();
    fireEvent.click(await screen.findByRole('button', { name: 'Paste' }));
    const area = screen.getByLabelText('Paste text questions');
    expect(area).toHaveAttribute('maxlength', '30000');
    expect(screen.getAllByText('0 / 30000')[0]).not.toHaveClass('text-warning');

    fireEvent.change(area, { target: { value: 'lang: en' } });
    expect(screen.getAllByText('8 / 30000')[0]).not.toHaveClass('text-warning');

    fireEvent.change(area, { target: { value: 'a'.repeat(30_000) } });
    expect(screen.getAllByText('30000 / 30000')[0]).toHaveClass('text-warning');
  });

  it('clears the pasted text after a successful import', async () => {
    renderEditor({
      write: importWrite(
        previewOf([{ line: 3, prompt: 'One', verdict: 'ok' }]),
      ),
    });
    await pasteText('lang: en\n## One?\nA');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Add 1 questions' }),
    );
    await screen.findByText('Added: 1. Skipped: 0.');

    expect(screen.getByLabelText('Paste text questions')).toHaveValue('');
  });
});

describe('fixing the format with AI', () => {
  const messy = '1. What is hoisting?\nAnswer: A';
  const fixed = 'lang: en\n\n## What is hoisting?\nA';
  const broken = previewOf([], [{ line: 1, code: 'missing_language' }]);
  const fixedPreview = previewOf([
    { line: 3, prompt: 'What is hoisting?', verdict: 'ok' },
  ]);

  const aiWrite =
    (clean: () => Response) =>
    (_method: string, path: string, body: unknown) => {
      if (path.endsWith('/import/clean')) return clean();
      if (path.endsWith('/import/preview'))
        return json(
          200,
          (body as { content: string }).content === fixed
            ? fixedPreview
            : broken,
        );
      return json(200, { added: 1, skipped: [] });
    };

  it('sends the text to AI only on click and previews the fixed text', async () => {
    const fetchMock = renderEditor({
      write: aiWrite(() =>
        json(200, { content: fixed, itemCount: 1, droppedCount: 2 }),
      ),
    });
    await pasteText(messy);

    const fix = await screen.findByRole('button', {
      name: 'Fix the format with AI',
    });
    expect(
      screen.getByText(/The text is sent to Google Gemini/),
    ).toBeInTheDocument();
    expect(writes(fetchMock, 'POST')).toHaveLength(1);

    fireEvent.click(fix);

    expect(
      await screen.findByText(
        'AI rearranged the text. Check the questions before adding them. Left out because AI changed them too much: 2.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Fix the format with AI' }),
    ).not.toBeInTheDocument();
    expect(
      writes(fetchMock, 'POST').map(([path, init]) => [
        path,
        (init as RequestInit).body,
      ]),
    ).toEqual([
      [
        '/api/collections/c-1/import/preview',
        JSON.stringify({ content: messy }),
      ],
      ['/api/collections/c-1/import/clean', JSON.stringify({ content: messy })],
      [
        '/api/collections/c-1/import/preview',
        JSON.stringify({ content: fixed }),
      ],
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Paste text questions')).toHaveValue(fixed);
  });

  it.each([
    [
      'an AI failure',
      () => json(502, { error: { code: 'ai_failed', message: 'x' } }),
      'AI could not fix the text. Fix the lines by hand or try again.',
    ],
    [
      'no questions found',
      () => json(200, { content: 'lang: en', itemCount: 0, droppedCount: 0 }),
      'AI found no questions in this text.',
    ],
  ])('keeps the pasted text and explains %s', async (_name, clean, message) => {
    renderEditor({ write: aiWrite(clean) });
    await pasteText(messy);
    fireEvent.click(
      await screen.findByRole('button', { name: 'Fix the format with AI' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Paste text questions')).toHaveValue(messy);
  });

  it('does not offer AI for a file over 30000 characters', async () => {
    renderEditor({ write: aiWrite(() => json(500, {})) });
    await chooseFile(fileOf(`What is hoisting?\n${'a'.repeat(30_000)}`));

    expect(
      await screen.findByText(
        'The AI fix works for texts up to 30000 characters.',
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Fix the format with AI' }),
    ).not.toBeInTheDocument();
  });
});
