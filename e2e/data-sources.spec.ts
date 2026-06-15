import { expect, test } from '@playwright/test';
import { createHash } from 'crypto';

test.describe('Data sources attribution', () => {
  test('opens the Settings About data sources screen', async ({ page }) => {
    let releaseDownload: () => void = () => {};
    const downloadReady = new Promise<void>((resolve) => {
      releaseDownload = resolve;
    });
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
          servingUnit: null,
          servingWeightsG: {},
          barcode: '000000000001',
          source: 'openfoodfacts',
          createdAt: '2026-06-10T00:00:00.000Z',
        },
      ],
    });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          units: 'imperial',
          measurementSystem: 'metric',
          theme: 'system',
          countryCode: 'US',
        })
      );
    });
    await page.route(
      'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases/latest',
      async (route) => {
        await route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            tag_name: 'food-seed-2026-06-10',
            published_at: '2026-06-10T00:00:00.000Z',
            assets: [
              {
                name: 'foods-us.branded.json',
                size: Buffer.byteLength(databasePayload),
                digest: `sha256:${createHash('sha256').update(databasePayload).digest('hex')}`,
                browser_download_url: 'https://example.test/e2e-us-branded-foods.json',
              },
              {
                name: 'foods-au.branded.json',
                size: Buffer.byteLength(databasePayload),
                digest: `sha256:${createHash('sha256').update(databasePayload).digest('hex')}`,
                browser_download_url: 'https://example.test/e2e-au-branded-foods.json',
              },
            ],
          }),
        });
      }
    );
    await page.route('https://example.test/e2e-us-branded-foods.json', async (route) => {
      await downloadReady;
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
    await expect(page.getByText('Suggested for US')).toBeVisible();
    await expect(page.getByText('Suggested', { exact: true })).toBeVisible();
    const dataSourcesScreen = page.getByTestId('data-sources-screen');
    await expect(dataSourcesScreen.getByText('United States', { exact: true })).toBeVisible();
    await expect(dataSourcesScreen.getByText('Australia', { exact: true })).toBeHidden();

    await page.getByLabel(/show all branded databases/i).click();
    await expect(dataSourcesScreen.getByText('Australia', { exact: true })).toBeVisible();

    await page
      .getByRole('button', { name: /download united states branded food database/i })
      .click();

    await expect(page.getByText('Downloading... 0%')).toBeVisible();
    await expect(page.getByTestId('download-progress-off-us')).toBeVisible();

    releaseDownload();
    await expect(page.getByText('Installed food-seed-2026-06-10 (1 foods)')).toBeVisible();

    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('tab', { name: /diary/i }).first().click();
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('E2E Branded Cereal');

    await expect(page.getByText('E2E Branded Cereal', { exact: true })).toBeVisible();
  });
});
