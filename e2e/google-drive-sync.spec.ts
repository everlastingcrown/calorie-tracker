import { test, expect } from '@playwright/test';

test.describe('Google Drive sync settings', () => {
  test('shows optional Google Drive sync from settings on web', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await expect(page.getByText('Google Drive sync')).toBeVisible();
    await expect(page.getByText('Web still works without sync.')).toBeVisible();
  });
});
