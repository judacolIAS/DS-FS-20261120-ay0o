import { defineConfig, devices } from '@playwright/test';
import {
  BASE_URL,
  E2E_API_PORT,
  E2E_DATABASE_URL,
  E2E_WEB_PORT,
} from './tests/e2e/support/environment';

function envWith(overrides: Record<string, string>): Record<string, string> {
  const base = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );
  return { ...base, ...overrides };
}

const VISUAL = /visual\.spec\.ts$/;

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results',
  globalTeardown: './tests/e2e/support/global-teardown.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  expect: {
    timeout: 7_000,
    toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' },
  },
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },

  // Dedicated environment: own API (NODE_ENV=test) on its own port against the
  // E2E database, plus the production web build served by `vite preview`.
  // `e2e:start` (via start-api.mjs, which also keeps test-results/api.log) drops/recreates the
  // database and runs migrations first.
  // Playwright stops both servers and `global-teardown` drops the database.
  webServer: [
    {
      command: 'node tests/e2e/support/start-api.mjs',
      url: `http://127.0.0.1:${E2E_API_PORT}/api/health/ready`,
      env: envWith({
        NODE_ENV: 'test',
        API_PORT: String(E2E_API_PORT),
        TEST_DATABASE_URL: E2E_DATABASE_URL,
        LOG_LEVEL: 'warn',
        CORS_ORIGINS: '',
      }),
      reuseExistingServer: false,
      timeout: 120_000,
      stderr: 'pipe',
    },
    {
      command: 'pnpm --filter web exec vite preview',
      url: BASE_URL,
      env: envWith({
        NODE_ENV: 'production',
        API_PORT: String(E2E_API_PORT),
        WEB_PORT: String(E2E_WEB_PORT),
      }),
      reuseExistingServer: false,
      timeout: 60_000,
      stderr: 'pipe',
    },
  ],

  projects: [
    // Fast default: bundled Chromium.
    { name: 'chromium', testIgnore: VISUAL, use: { ...devices['Desktop Chrome'] } },
    // Real browsers installed on the machine (not bundled builds).
    {
      name: 'chrome',
      testIgnore: VISUAL,
      use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    },
    { name: 'msedge', testIgnore: VISUAL, use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    { name: 'firefox', testIgnore: VISUAL, use: { ...devices['Desktop Firefox'] } },
    { name: 'mobile', testIgnore: VISUAL, use: { ...devices['Pixel 7'] } },
    // Screenshot baselines: Chromium only, fixed viewport. Baselines are OS-specific.
    {
      name: 'visual',
      testMatch: VISUAL,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
});
