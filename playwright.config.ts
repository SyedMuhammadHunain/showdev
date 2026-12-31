import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 180_000,
  fullyParallel: true,
  workers: 3,
  outputDir: '.demo-cr/test-results',
  use: {
    baseURL: 'http://127.0.0.1:5173',
    channel: 'chrome',
    // Headless Chrome draws 3D in software unless told otherwise, about ten times slower.
    launchOptions: { args: ['--use-angle=gl', '--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  webServer: { command: 'pnpm dev', url: 'http://127.0.0.1:5173', reuseExistingServer: true },
});
