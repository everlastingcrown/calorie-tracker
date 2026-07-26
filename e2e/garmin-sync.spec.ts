import { test, expect } from '@playwright/test';

test.describe('Garmin sync settings', () => {
  test('exposes Garmin connection on web', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await expect(page.getByText('Garmin', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Connect Garmin/i })).toBeEnabled();
  });
});
