import { test, expect } from '@playwright/test';

test.describe('Garmin Health Connect source settings', () => {
  test('keeps Garmin bridge setup inside Health Connect on web', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await expect(page.getByText('Health Connect', { exact: true })).toBeVisible();
    await expect(page.getByText('Garmin via bridge', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use Garmin via bridge' })).toBeEnabled();
    await expect(page.getByText('Garmin', { exact: true })).toHaveCount(0);
  });
});
