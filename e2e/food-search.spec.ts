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

  test('looks up an Open Food Facts barcode and opens quick add', async ({ page }) => {
    await page.route('https://world.openfoodfacts.org/api/v2/product/737628064502.json*', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          status: 1,
          code: '737628064502',
          product: {
            code: '737628064502',
            product_name: 'Black Beans',
            brands: 'Sample Brand',
            serving_quantity: 130,
            nutriments: {
              'energy-kcal_100g': 92,
              proteins_100g: 6,
              carbohydrates_100g: 16,
              fat_100g: 0.5,
            },
          },
        }),
      })
    );

    await page.goto('/');
    await page
      .getByRole('tab', { name: /search/i })
      .first()
      .click();

    await page.getByText('Barcode').click();
    await page.getByRole('textbox', { name: /barcode number/i }).fill('737628064502');
    await page.getByRole('button', { name: /look up barcode/i }).click();

    await expect(page.getByText('Sample Brand - Black Beans').last()).toBeVisible();
    await expect(page.getByRole('button', { name: /add to today's diary/i })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /food quantity/i })).toHaveValue('130');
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
