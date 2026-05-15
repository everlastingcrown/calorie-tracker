import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.BASE_URL ?? 'http://localhost:8081';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: [['html', { open: 'never' }]],
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  // Export the static web bundle and serve it cleanly to avoid file watcher (ENOSPC) limits.
  // If BASE_URL is provided, assume a server is already running and skip the webServer block.
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'npx expo export --platform web && npx serve dist -p 8081',
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120000,
        stdout: 'ignore', // Hides the verbose build output from your test runs
        stderr: 'pipe', // Surfaces errors if the build or serve step fails
      },
});
