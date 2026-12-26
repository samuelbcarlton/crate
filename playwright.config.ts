import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3911';

export default defineConfig({
  testDir: './tests/browser',
  workers: 2,
  use: { baseURL, channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 960 } } },
    { name: 'tablet', use: { ...devices['iPad Mini'], defaultBrowserType: 'chromium' } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
  webServer: {
    command: 'npm run start -- 3911',
    url: baseURL,
  },
});
