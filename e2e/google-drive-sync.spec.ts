import { test, expect } from '@playwright/test';

test.describe('Google Drive sync settings', () => {
  test('shows optional Google Drive sync from settings on web', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Sync & backup settings' }).click();

    await expect(page.getByText('Cloud backup — Google Drive')).toBeVisible();
    await expect(
      page.getByText(/Syncs diary and exercise entries, custom and quick-add foods/i)
    ).toBeVisible();
    await expect(
      page.getByText(/food-source references, saved meals, targets, profile/i)
    ).toBeVisible();
    await expect(
      page.getByText(/Bundled and branded food database content, credentials, permissions/i)
    ).toBeVisible();
    await expect(page.getByText('OneDrive sync')).toHaveCount(0);
    await expect(page.getByText('Web still works without sync.')).toHaveCount(1);
  });

  test('shows cached settings with an offline indicator', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        get: () => false,
      });
    });

    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Sync & backup settings' }).click();

    await expect(page.getByTestId('settings-offline-banner')).toContainText("You're offline");
    await expect(page.getByText(/Showing saved settings and cached data/i)).toBeVisible();
    await expect(page.getByText('Cloud backup — Google Drive')).toBeVisible();
    await expect(page.getByText('OneDrive sync')).toHaveCount(0);
  });
});
