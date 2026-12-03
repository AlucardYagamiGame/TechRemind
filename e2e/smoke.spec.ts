import { expect, test } from '@playwright/test';

test.use({ locale: 'en-US' });

test('the Dashboard shows the Topics returned by the backend', async ({
  page,
  request,
}) => {
  const apiResponse = await request.get('/api/topics');
  expect(apiResponse.ok()).toBe(true);
  const { topics } = (await apiResponse.json()) as {
    topics: { name: { en: string } }[];
  };
  expect(topics.length).toBeGreaterThan(0);

  await page.goto('/');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Interview Preparation',
  );
  for (const topic of topics) {
    await expect(
      page.getByRole('heading', { name: topic.name.en, exact: true }),
    ).toBeVisible();
  }
});
