import { expect, test } from '@playwright/test';

test.describe('Connected health auto sync', () => {
  test('keeps connected health sync controls available from settings', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /Settings/i })
      .first()
      .click();

    await expect(page.getByText('Health sync', { exact: true })).toBeVisible();
    await expect(page.getByText('Selected source: None')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sync health data now' })).toBeEnabled();
    await page.getByRole('button', { name: 'Sync health data now' }).click();
    await expect(page.getByTestId('manual-health-sync-status')).toHaveText(
      'No connected health app is ready to sync.'
    );
    await expect(page.getByText('Google Fit connection retired')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Connect Google Fit/i })).toHaveCount(0);
    await expect(page.getByText('Health Connect', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Use all Health Connect sources' })
    ).toBeDisabled();
    await expect(page.getByText('All connected apps', { exact: true })).toBeVisible();
    await expect(page.getByText('Garmin via bridge', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use Garmin via bridge' })).toBeEnabled();
    await expect(page.getByText('Garmin', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /sync/i })).toHaveCount(1);
  });
});
