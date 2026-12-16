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

const turnstileStub = `
window.turnstile = {
  render: (_container, options) => {
    options.callback('e2e-token');
    return 'e2e-widget';
  },
  remove: () => undefined,
};
`;

const turnstileScript = '**/challenges.cloudflare.com/turnstile/v0/api.js*';

test('registration sends the Human check token, asks for the code, and a wrong one is refused', async ({
  page,
}) => {
  await page.route(turnstileScript, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: turnstileStub }),
  );
  let sent: unknown;
  await page.route('**/api/auth/register/request-code', (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({
      json: { attemptId: '00000000-0000-4000-8000-000000000000' },
    });
  });
  await page.goto('/register');

  await page.getByLabel('Email').fill('e2e@example.com');
  await page.getByRole('button', { name: 'Get the code' }).click();
  await page.getByLabel('Code from the email').fill('000000');
  await page.getByRole('button', { name: 'Continue' }).click();

  expect(sent).toMatchObject({
    email: 'e2e@example.com',
    turnstileToken: 'e2e-token',
  });
  await expect(page.getByRole('alert')).toContainText(
    'The code is wrong or no longer works',
  );
});

test('registration shows the refusal of the Human check', async ({ page }) => {
  await page.route(turnstileScript, (route) =>
    route.fulfill({ contentType: 'text/javascript', body: turnstileStub }),
  );
  await page.route('**/api/auth/register/request-code', (route) =>
    route.fulfill({
      status: 400,
      json: { error: { code: 'captcha_failed', message: 'failed' } },
    }),
  );
  await page.goto('/register');

  await page.getByLabel('Email').fill('e2e@example.com');
  await page.getByRole('button', { name: 'Get the code' }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'The human check failed. Please try again.',
  );
});

test('registration cannot start when the Human check is blocked', async ({
  page,
}) => {
  await page.route(turnstileScript, (route) => route.abort());
  await page.goto('/register');

  await expect(page.getByRole('alert')).toContainText(
    'The human check could not be loaded',
  );
  await expect(
    page.getByRole('button', { name: 'Get the code' }),
  ).toBeDisabled();
});
