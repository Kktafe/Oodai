import { defineConfig } from '@playwright/test';

/** The app built with a helper, talking to the real helper code in Cloudflare's own engine. Needs `npm ci` in helper/. */
export default defineConfig({
  testDir: 'tests/e2e-helper', workers: 1, forbidOnly: !!process.env.CI, retries: process.env.CI ? 1 : 0, reporter: process.env.CI ? 'github' : 'line',
  use: { baseURL: 'http://localhost:4174/', viewport: { width: 407, height: 800 }, isMobile: true, hasTouch: true },
  webServer: [
    { command: 'npx vite build --outDir dist-helper && npx vite preview --outDir dist-helper --port 4174 --strictPort', url: 'http://localhost:4174/', env: { HELPER_URL: 'http://localhost:8787' } },
    { command: 'npm run bundle && node test/serve.mjs', cwd: 'helper', url: 'http://localhost:8787/health' },
  ],
});
