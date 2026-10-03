import { expect, test } from '@playwright/test';

test.describe('Health Connect sync', () => {
  for (const theme of ['Light', 'Dark']) {
    test(`shows a visibly disabled health sync button in ${theme.toLowerCase()} theme`, async ({
      page,
    }) => {
      await page.goto('/');
      await page
        .getByRole('tab', { name: /Settings/i })
        .first()
        .click();
      await page.getByRole('button', { name: 'Open Display & food settings' }).click();
      await page.getByRole('button', { name: `Use ${theme} theme` }).click();
      await page.getByRole('button', { name: /back to settings/i }).click();
      await page.getByRole('button', { name: 'Open Integrations settings' }).click();

      await expect(page.getByText('Health Connect', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Connect Health Connect' })).toBeDisabled();
      const syncButton = page.getByRole('button', { name: 'Sync health data now' });
      await expect(syncButton).toBeDisabled();
      await expect(syncButton).toHaveAttribute('aria-disabled', 'true');
      await expect(syncButton).toHaveCSS('opacity', '0.5');
      await syncButton.click({ force: true });
      await expect(page.getByTestId('manual-health-sync-status')).toHaveCount(0);
      await expect(page.getByTestId('health-sync-error-banner')).toHaveCount(0);
      await expect(page.getByText('Google Fit connection retired')).toHaveCount(0);
      await expect(page.getByRole('button', { name: /Connect Google Fit/i })).toHaveCount(0);
      await expect(page.getByText(/Garmin/i)).toHaveCount(0);
      await expect(page.getByRole('button', { name: /sync/i })).toHaveCount(1);
    });
  }
});
