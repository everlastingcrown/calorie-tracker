/* global __dirname */
const { defineConfig, devices } = require('@playwright/test');
const crypto = require('node:crypto');

// 1. Calculate a unique port based on the directory path
const getUniquePort = () => {
  const hash = crypto.createHash('md5').update(__dirname).digest('hex');
  return 10000 + (parseInt(hash.substring(0, 4), 16) % 50000);
};

const isCI = !!process.env.CI;
const port = isCI ? 8081 : getUniquePort();
const baseURL = process.env.BASE_URL ?? `http://localhost:${port}`;

module.exports = defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 1 : undefined,
  reporter: isCI ? 'line' : 'dot',
  quiet: !isCI, // Reduces tokens for agents
  use: {
    baseURL,
    launchOptions: {
      args: ['--no-zygote'],
    },
    storageState: {
      cookies: [],
      origins: [
        {
          origin: baseURL,
          localStorage: [
            { name: 'calorie-tracker:onboarding-completed', value: '1' },
            { name: 'calorie-tracker:health-disclaimer-accepted-version', value: '1' },
            { name: 'calorie-tracker:calorieTargetCalculatorDisclaimerVersion', value: '2' },
            { name: 'calorie-tracker:add-food-hold-tooltip-dismissed', value: '1' },
            { name: 'calorie-tracker:diary-tutorial-completed', value: '1' },
          ],
        },
      ],
    },
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        // 2. Build the static app and serve it cleanly (no file watchers)
        command: `EXPO_PUBLIC_E2E_ERROR_BOUNDARY=1 npx expo export --platform web && npx serve dist -p ${port}`,
        url: baseURL,
        reuseExistingServer: !isCI,
        timeout: 120000,
        stdout: 'ignore',
        stderr: 'pipe',
      },
});
