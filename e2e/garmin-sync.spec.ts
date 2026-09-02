import { test, expect } from '@playwright/test';

test.describe('Retired Garmin connection settings', () => {
  test('does not expose Garmin as a provider, bridge, or account route', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Integrations settings' }).click();

    await expect(page.getByText('Health Connect', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect Health Connect' })).toHaveCount(1);
    await expect(page.getByText(/Garmin/i)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Garmin/i })).toHaveCount(0);
  });
});
