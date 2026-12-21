import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);

const apiPort = Number(process.env.API_PORT) || 3001;
const webPort = Number(process.env.WEB_PORT) || 5173;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${webPort}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'npm run dev -w apps/api',
      url: `http://localhost:${apiPort}/api/version`,
      env: { TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA' },
      reuseExistingServer: !isCI,
    },
    {
      command: 'npm run dev -w apps/web',
      url: `http://localhost:${webPort}`,
      env: { VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA' },
      reuseExistingServer: !isCI,
    },
  ],
});
