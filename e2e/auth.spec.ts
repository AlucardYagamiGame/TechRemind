// The auth screens against the real API and its database (DATABASE_URL from .env).
// Only safe actions: nothing here creates an account or sends an email.
import { expect, test } from '@playwright/test';

// The texts below are English.
test.use({ locale: 'en-US' });

test('a login with unknown credentials is refused by the real backend', async ({ page }) => {
  await page.goto('/login');

  // A new address each run, so the limit of failed logins (per IP and email) is never reached.
  await page.getByLabel('Email', { exact: true }).fill(`e2e-nobody-${Date.now()}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill('not-a-real-password');
  await page.getByRole('button', { name: 'Log in' }).click();

  // Also proves that the proxy lets a POST through: the Origin check would answer with another error.
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
  await expect(page).toHaveURL(/\/login$/);
});

test('a Verification link with an unknown token no longer works', async ({ page }) => {
  await page.goto('/verify-email?token=e2e-unknown-token');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('This link no longer works');
  // The token does not stay in the address.
  await expect(page).toHaveURL(/\/verify-email$/);
  await expect(page.getByRole('button', { name: 'Resend email' })).toBeEnabled();
});

test('login and registration lead to each other', async ({ page }) => {
  await page.goto('/login');

  await page.getByRole('link', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Create account');

  await page.getByRole('link', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Log in');
});
