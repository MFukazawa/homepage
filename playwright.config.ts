import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:43829';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL, browserName: 'chromium' },
  webServer: {
    command: 'pnpm build && pnpm exec astro preview --ignore-lock --host 127.0.0.1 --port 43829',
    url: baseURL,
    timeout: 60000,
  },
});
