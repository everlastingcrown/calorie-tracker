import { expect, test } from '@playwright/test';
import { createHash } from 'crypto';

test.describe('Data sources attribution', () => {
  test('opens the Settings About data sources screen', async ({ page }) => {
    const databasePayload = JSON.stringify({
      foods: [
        {
          id: 'e2e-branded-food',
          name: 'E2E Branded Cereal',
          caloriesPer100g: 380,
          proteinPer100g: 8,
          carbsPer100g: 74,
          fatPer100g: 4,
          servingSizeG: 40,
          barcode: '000000000001',
          createdAt: '2026-06-10T00:00:00.000Z',
        },
      ],
    });
    await page.route('**/branded-food-databases.manifest.json', async (route) => {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          schemaVersion: 1,
          generatedAt: '2026-06-10T00:00:00.000Z',
          databases: [
            {
              id: 'e2e-us',
              countryCode: 'US',
              countryName: 'United States',
              version: '2026-06',
              foodCount: 1,
              url: 'https://example.test/e2e-us-branded-foods.json',
              sha256: createHash('sha256').update(databasePayload).digest('hex'),
              sizeBytes: Buffer.byteLength(databasePayload),
              source: 'Open Food Facts',
              license: 'ODbL 1.0',
            },
          ],
        }),
      });
    });
    await page.route('https://example.test/e2e-us-branded-foods.json', async (route) => {
      await route.fulfill({
        contentType: 'application/json',
        body: databasePayload,
      });
    });

    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await page.getByRole('button', { name: /open data sources/i }).click();

    await expect(page.getByTestId('data-sources-screen')).toBeVisible();
    await expect(page.getByText('USDA FoodData Central')).toBeVisible();
    await expect(
      page.getByText('CC0 1.0 Universal (public domain)', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('Australian Food Composition Database', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('Creative Commons Attribution 4.0 Australia (CC BY 4.0)', { exact: true })
    ).toBeVisible();
    await expect(page.getByText('Open Food Facts', { exact: true })).toBeVisible();
    await expect(
      page.getByText('Open Database License (ODbL) 1.0; Database Contents License (DbCL) 1.0', {
        exact: true,
      })
    ).toBeVisible();
    await expect(page.getByText('0 foods bundled; fetched on demand')).toBeVisible();
    await expect(page.getByRole('link', { name: /open open food facts license/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /open open food facts source/i })).toBeVisible();
    await expect(
      page.getByTestId('data-sources-screen').getByText('Branded food databases')
    ).toBeVisible();
    await expect(page.getByText('United States')).toBeVisible();

    await page
      .getByRole('button', { name: /download united states branded food database/i })
      .click();

    await expect(page.getByText('Installed 2026-06 (1 foods)')).toBeVisible();
  });
});
