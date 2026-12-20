import { expect, test, type Page, type Route } from '@playwright/test';

test.use({ locale: 'en-US' });

interface StoredQuestion {
  id: string;
  prompt: string;
  answer: string;
}

interface Backend {
  sessionBodies: unknown[];
}

const collectionId = '11111111-1111-4111-8111-111111111111';
const normalize = (text: string) => text.trim().toLowerCase();

const topic = {
  slug: 'javascript',
  name: { uk: 'JavaScript (основи)', en: 'JavaScript Core' },
  description: { uk: '', en: '' },
  quizEnabled: true,
  questionCount: 2,
  reviewedCount: 0,
  readinessPercent: 0,
};

const dto = (question: StoredQuestion) => ({
  id: question.id,
  prompt: { uk: '', en: question.prompt },
  answer: { uk: '', en: question.answer },
  explanation: { uk: '', en: '' },
});

async function mockBackend(page: Page): Promise<Backend> {
  const backend: Backend = { sessionBodies: [] };
  let title: string | null = null;
  const questions: StoredQuestion[] = [];
  let nextId = 1;
  const add = (prompt: string, answer: string) =>
    questions.push({ id: `q-${nextId++}`, prompt, answer });

  const parse = (content: string) =>
    [...content.matchAll(/^## (.+)\n(.+)$/gm)].map((match) => ({
      line: content.slice(0, match.index).split('\n').length,
      prompt: match[1] ?? '',
      answer: match[2] ?? '',
    }));

  const judge = (content: string) => {
    const known = new Set(questions.map((item) => normalize(item.prompt)));
    return parse(content).map((item) => {
      const verdict = known.has(normalize(item.prompt)) ? 'exact' : 'ok';
      if (verdict === 'ok') known.add(normalize(item.prompt));
      return { ...item, explanation: '', verdict };
    });
  };

  const answer = (route: Route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    const reply = (json: unknown, status = 200) =>
      route.fulfill({ status, json });

    if (pathname === '/api/auth/me')
      return reply({ user: { email: 'admin@example.com', role: 'admin' } });
    if (pathname === '/api/topics') return reply({ topics: [topic] });
    if (pathname === '/api/sessions/shortcuts')
      return reply({ unknownCount: 0, forReviewCount: 0, hasProgress: false });

    if (pathname === '/api/collections' && method === 'GET')
      return reply({
        collections: title
          ? [
              {
                id: collectionId,
                title,
                questionCount: questions.length,
                translated: { uk: 0, en: questions.length },
                updatedAt: '2026-12-02T10:00:00.000Z',
              },
            ]
          : [],
      });
    if (pathname === '/api/collections' && method === 'POST') {
      title = String(body.title);
      return reply(
        {
          collection: {
            id: collectionId,
            title,
            createdAt: '2026-12-02T10:00:00.000Z',
            updatedAt: '2026-12-02T10:00:00.000Z',
          },
        },
        201,
      );
    }

    const base = `/api/collections/${collectionId}`;
    if (pathname === base)
      return reply({
        collection: {
          id: collectionId,
          title,
          createdAt: '2026-12-02T10:00:00.000Z',
          updatedAt: '2026-12-02T10:00:00.000Z',
        },
      });
    if (pathname === `${base}/questions` && method === 'GET')
      return reply({ questions: questions.map(dto) });
    if (pathname === `${base}/questions` && method === 'POST') {
      const prompt = body.prompt as { en: string };
      const answerText = body.answer as { en: string };
      add(prompt.en, answerText.en);
      return reply({ question: dto(questions.at(-1)!) }, 201);
    }
    if (pathname === `${base}/import/preview`) {
      const items = judge(String(body.content));
      return reply({ language: 'en', items, errors: [] });
    }
    if (pathname === `${base}/import/confirm`) {
      const items = judge(String(body.content));
      for (const item of items)
        if (item.verdict === 'ok') add(item.prompt, item.answer);
      return reply({
        added: items.filter((item) => item.verdict === 'ok').length,
        skipped: items
          .filter((item) => item.verdict !== 'ok')
          .map((item) => ({ line: item.line, reason: item.verdict })),
      });
    }

    if (pathname === '/api/sessions' && method === 'POST') {
      backend.sessionBodies.push(body);
      return reply({
        questions: questions.slice(0, Number(body.count)).map((item) => ({
          id: item.id,
          slug: null,
          topicSlug: null,
          collectionId,
          mode: 'self_check',
          prompt: { uk: '', en: item.prompt },
          answer: { uk: '', en: item.answer },
          explanation: null,
          status: 'new',
        })),
      });
    }
    if (pathname.startsWith('/api/progress/')) return reply({});

    return route.fulfill({
      status: 404,
      json: { error: { code: 'not_found' } },
    });
  };

  await page.route('**/api/**', answer);
  return backend;
}

test('an Admin builds a Collection, imports a file and practises it', async ({
  page,
}) => {
  const backend = await mockBackend(page);

  await page.goto('/collections');
  await expect(page.getByText('No topics yet')).toBeVisible();

  await page.getByLabel('Topic name').fill('JS notes');
  await page.getByRole('button', { name: 'Create my topic' }).click();
  await expect(page).toHaveURL(new RegExp(`/collections/${collectionId}$`));
  await expect(page.getByText('No questions yet')).toBeVisible();

  await page.getByRole('button', { name: 'Add question' }).click();
  await page
    .getByRole('group', { name: 'Language' })
    .getByRole('radio', { name: 'English' })
    .click();
  await page.getByLabel('Question (English)').fill('What is a closure?');
  await page.getByLabel('Answer (English)').fill('A function with its scope.');
  await page.getByLabel('Explanation (English)').fill('It keeps its scope.');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Questions: 1')).toBeVisible();

  await page.getByRole('button', { name: 'Paste' }).click();
  await page.getByLabel('Upload .md or .txt file').setInputFiles({
    name: 'questions.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(
      [
        'lang: en',
        '',
        '## What is a closure?',
        'Already added.',
        '',
        '## What is hoisting?',
        'Declarations move to the top of their scope.',
        '',
      ].join('\n'),
    ),
  });
  await expect(page.getByText('Already yours', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add 1 questions' }).click();
  await page.getByRole('button', { name: 'No', exact: true }).click();
  await expect(page.getByText('Added: 1. Skipped: 1.')).toBeVisible();
  await expect(page.getByText('Questions: 2')).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'What is hoisting?' }),
  ).toBeVisible();

  await page.goto('/');
  await page.getByRole('heading', { level: 3, name: 'JS notes' }).click();
  await expect(page.getByRole('checkbox', { name: 'JS notes' })).toBeChecked();
  await page
    .getByRole('complementary', { name: 'Start a session' })
    .getByRole('button', { name: 'Start session' })
    .click();

  await expect(page).toHaveURL(/\/session$/);
  await expect(
    page.getByRole('heading', { level: 1, name: 'What is a closure?' }),
  ).toBeVisible();
  await expect(page.getByText('JS notes')).toBeVisible();
  expect(backend.sessionBodies).toEqual([
    {
      mode: 'self_check',
      topicSlugs: [],
      collectionIds: [collectionId],
      count: 2,
    },
  ]);
});
