import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3911';

export default defineConfig({
  testDir: './tests/browser',
  workers: 2,
  use: { baseURL, channel: 'chrome', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 960 } } },
    { name: 'mobile', use: { ...devices['iPhone 13'], defaultBrowserType: 'chromium' } },
  ],
  webServer: {
    command: 'npm run start -- --hostname 127.0.0.1 --port 3911',
    url: baseURL,
    env: {
      CRATE_APPROVAL_SECRET: randomBytes(32).toString('hex'),
      OPENAI_API_KEY: '',
      CRATE_LIVE_TRIAL_APPROVAL: '',
    },
  },
});
