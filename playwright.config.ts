import { defineConfig } from '@playwright/test';

const phone = { viewport: { width: 407, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
export default defineConfig({
  testDir: 'tests/e2e', fullyParallel: true, forbidOnly: !!process.env.CI, retries: process.env.CI ? 1 : 0, timeout: 30_000,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'line',
  use: { baseURL: 'http://localhost:4173/', trace: 'on-first-retry' },
  projects: [{ name: 'phone', use: phone }],
  webServer: { command: 'npm run preview', url: 'http://localhost:4173/', reuseExistingServer: !process.env.CI },
});
