import { expect, test } from '@playwright/test';

test.describe('Health Connect sync', () => {
  test('shows one Health Connect connection route on web', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /Settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: 'Use Dark theme' }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Integrations settings' }).click();

    await expect(page.getByText('Health Connect', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect Health Connect' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Sync health data now' })).toBeDisabled();
    await expect(page.getByText('Google Fit connection retired')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Connect Google Fit/i })).toHaveCount(0);
    await expect(page.getByText(/Garmin/i)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /sync/i })).toHaveCount(1);
  });
});
