import { defineConfig, devices } from '@playwright/test';
// E2E_URL points the tests at a server that is already running, for example a dev server of your own.
const own = process.env.E2E_URL;
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  workers: 4,
  use: {
    baseURL: own ?? 'http://localhost:4173/',
    trace: 'retain-on-failure',
    launchOptions: { args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] },
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: own ? undefined : { command: 'npx vite build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173/', reuseExistingServer: true, timeout: 120_000 },
});
