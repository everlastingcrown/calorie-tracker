import { expect, test } from '@playwright/test';

test.describe('Data sources attribution', () => {
  test('opens the Settings About data sources screen', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await page.getByRole('button', { name: /open data sources/i }).click();

    await expect(page.getByTestId('data-sources-screen')).toBeVisible();
    await expect(page.getByText('USDA FoodData Central')).toBeVisible();
    await expect(page.getByText('Public domain', { exact: true })).toBeVisible();
    await expect(page.getByText('FSANZ AUSNUT 2023')).toBeVisible();
    await expect(page.getByText('CC BY 4.0', { exact: true })).toBeVisible();
    await expect(page.getByText('Open Food Facts', { exact: true })).toBeVisible();
    await expect(page.getByText('ODbL 1.0', { exact: true })).toBeVisible();
    await expect(page.getByText('0 foods bundled; fetched on demand')).toBeVisible();
    await expect(page.getByRole('link', { name: /open open food facts source/i })).toBeVisible();
  });
});
