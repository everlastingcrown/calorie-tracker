import { test, expect } from '@playwright/test';

test.describe('Unified food search', () => {
  test('shows a single search input and grouped personal results', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /search/i })
      .first()
      .click();

    await expect(page.getByRole('textbox', { name: /search foods/i })).toBeVisible();
    await expect(page.getByText('My Foods')).toBeVisible();
  });

  test('opens manual barcode lookup from search', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /search/i })
      .first()
      .click();

    await page.getByText('Barcode').click();

    await expect(page.getByText('Barcode Lookup')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /barcode number/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /look up barcode/i })).toBeVisible();
  });

  test('searches bundled AUSNUT foods offline', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /search/i })
      .first()
      .click();

    await page.getByRole('textbox', { name: /search foods/i }).fill('acai bowl');

    await expect(page.getByText('Bundled Foods')).toBeVisible();
    await expect(page.getByText('Acai bowl', { exact: true })).toBeVisible();
  });
});
