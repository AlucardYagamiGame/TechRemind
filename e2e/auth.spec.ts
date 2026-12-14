import { expect, test } from '@playwright/test';

test.use({ locale: 'en-US' });

test('a login with unknown credentials is refused by the real backend', async ({
  page,
}) => {
  await page.goto('/login');

  await page
    .getByLabel('Email', { exact: true })
    .fill(`e2e-nobody-${Date.now()}@example.com`);
  await page
    .getByLabel('Password', { exact: true })
    .fill('not-a-real-password');
  await page.getByRole('button', { name: 'Log in' }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'Email or password is incorrect.',
  );
  await expect(page).toHaveURL(/\/login$/);
});

test('a Verification link with an unknown token no longer works', async ({
  page,
}) => {
  await page.goto('/verify-email?token=e2e-unknown-token');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'This link no longer works',
  );
  await expect(page).toHaveURL(/\/verify-email$/);
  await expect(
    page.getByRole('button', { name: 'Resend email' }),
  ).toBeEnabled();
});

test('login and registration lead to each other', async ({ page }) => {
  await page.goto('/login');

  await page.getByRole('link', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Create account',
  );

  await page.getByRole('link', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Log in');
});

test('registration asks for the code, and a wrong one is refused', async ({
  page,
}) => {
  await page.route('**/api/auth/register/request-code', (route) =>
    route.fulfill({
      json: { attemptId: '00000000-0000-4000-8000-000000000000' },
    }),
  );
  await page.goto('/register');

  await page.getByLabel('Email').fill('e2e@example.com');
  await page.getByRole('button', { name: 'Get the code' }).click();
  await page.getByLabel('Code from the email').fill('000000');
  await page.getByRole('button', { name: 'Continue' }).click();

  await expect(page.getByRole('alert')).toContainText(
    'The code is wrong or no longer works',
  );
});
