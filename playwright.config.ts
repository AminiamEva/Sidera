import { defineConfig, devices } from '@playwright/test';

const url = 'http://127.0.0.1:4173/Sidera/';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60000,
  expect: { timeout: 10000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI
    ? [['list'], ['html', { open: 'never' }]]
    : [['list']],
  use: {
    baseURL: url,
    locale: 'en-US',
    timezoneId: 'UTC',
    permissions: ['geolocation'],
    geolocation: { latitude: 39.9042, longitude: 116.4074, accuracy: 20 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
      testIgnore: /mobile\.spec\.ts/,
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 800 } },
      testIgnore: /mobile\.spec\.ts/,
      grep: /@cross/,
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 800 } },
      testIgnore: /mobile\.spec\.ts/,
      grep: /@cross/,
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 7'] },
      testMatch: /mobile\.spec\.ts/,
    },
  ],
  webServer: {
    // Serve the production build under the GitHub Pages project sub-path.
    command: 'node scripts/serve.mjs dist 4173 /Sidera/',
    url,
    reuseExistingServer: !process.env.CI,
    timeout: 30000,
  },
});
