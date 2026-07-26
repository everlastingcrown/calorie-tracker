import { test, expect } from '@playwright/test';

test.describe('Google Fit sync settings', () => {
  test('exposes Google Fit connection on web', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await expect(page.getByText('Google Fit', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Connect Google Fit/i })).toBeEnabled();
  });
});
