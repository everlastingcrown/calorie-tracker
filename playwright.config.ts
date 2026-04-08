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
  // Start the Expo web dev server automatically when running locally.
  // In CI, pre-build with `npx expo export --platform web` and serve with
  // `BASE_URL=http://localhost:8082 npx serve dist -p 8082` before running tests.
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'npx expo start --web --port 8081',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 120000,
      },
});
