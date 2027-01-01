import { defineConfig } from '@playwright/test';
import { GPU_ARGS } from './src/server/capture/launch-browser.ts';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180_000,
  fullyParallel: true,
  workers: 3,
  outputDir: '.demo-cr/test-results',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    channel: 'chrome',
    launchOptions: { args: GPU_ARGS },
  },
  webServer: { command: 'pnpm dev', url: 'http://127.0.0.1:5173', reuseExistingServer: true },
});
