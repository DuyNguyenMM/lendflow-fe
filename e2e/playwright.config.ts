import { defineConfig, devices } from '@playwright/test';

const CUSTOMER_URL = process.env.CUSTOMER_URL ?? 'http://localhost:5101';

export default defineConfig({
  testDir: './tests',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: CUSTOMER_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    channel: process.env.PW_CHANNEL || undefined,
  },
  projects: [{ name: 'customer-chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.CUSTOMER_URL ? undefined : {
    command: 'pnpm --filter @lendflow/customer-web dev',
    url: CUSTOMER_URL,
    reuseExistingServer: true,
    cwd: '..',
    timeout: 60_000,
  },
});
