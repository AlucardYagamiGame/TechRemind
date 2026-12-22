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

  it('opens the Paste panel after the prompt is copied', async () => {
    renderEditor();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Copy prompt for AI' }),
    );

    expect(
      screen.getByRole('textbox', { name: 'Paste text questions' }),
    ).toBeInTheDocument();
  });
});

const created = {
  id: 'q-3',
  prompt: { uk: '', en: 'What is hoisting?' },
  answer: { uk: '', en: 'Declarations move up.' },
  explanation: empty,
};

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
    expect(screen.getByRole('status')).toHaveTextContent('Question added');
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
      (await screen.findByText('Question added to JS notes')).parentElement,
    ).toHaveTextContent('Skipped: 1');
    expect(
      screen.queryByRole('textbox', { name: 'Paste text questions' }),
    ).not.toBeInTheDocument();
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
});

const pasteText = async (text: string) => {
  fireEvent.click(await screen.findByRole('button', { name: 'Paste' }));
  fireEvent.change(screen.getByLabelText('Paste text questions'), {
    target: { value: text },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Load questions' }));
};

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
});
