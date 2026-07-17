import { expect, test } from '@playwright/test';

test.describe('Connected health auto sync', () => {
  test('keeps connected health sync controls available from settings', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /Settings/i })
      .first()
      .click();

    await expect(page.getByText('Google Fit sync')).toBeVisible();
    await expect(page.getByText('Active health sync provider: None')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sync health data now' })).toBeEnabled();
    await page.getByRole('button', { name: 'Sync health data now' }).click();
    await expect(page.getByTestId('manual-health-sync-status')).toHaveText(
      'No connected health app is ready to sync.'
    );
    await expect(page.getByRole('button', { name: /Connect Google Fit/i })).toBeEnabled();
    await expect(page.getByText('Garmin sync')).toBeVisible();
    await expect(page.getByRole('button', { name: /Connect Garmin/i })).toBeEnabled();
  });
});
