import { expect, test } from '@playwright/test';
import { createHash } from 'crypto';

test.describe('Data sources attribution', () => {
  test('opens the Settings About data sources screen', async ({ page }) => {
    const foods = Array.from({ length: 6001 }, (_, index) => ({
      id: index === 0 ? 'e2e-branded-food' : `e2e-branded-food-${index}`,
      name: index === 0 ? 'E2E Branded Cereal' : `E2E Branded Food ${index}`,
      caloriesPer100g: 380,
      proteinPer100g: 8,
      carbsPer100g: 74,
      fatPer100g: 4,
      servingSizeG: 40,
      servingUnit: null,
      servingWeightsG: {},
      barcode: `000000${String(index).padStart(6, '0')}`,
      source: 'openfoodfacts',
      createdAt: '2026-06-10T00:00:00.000Z',
    }));
    const databasePayload = JSON.stringify({
      foods,
    });
    const firstDownloadChunk = databasePayload.slice(0, Math.floor(databasePayload.length / 2));
    const secondDownloadChunk = databasePayload.slice(firstDownloadChunk.length);
    const firstDownloadPercent = Math.round(
      (Buffer.byteLength(firstDownloadChunk) / Buffer.byteLength(databasePayload)) * 100
    );
    await page.addInitScript(() => {
      window.requestAnimationFrame = (callback) =>
        window.setTimeout(() => callback(performance.now()), 50);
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
    await page.addInitScript(
      ({ bodyChunks, downloadUrl }) => {
        const originalFetch = window.fetch.bind(window);

        window.fetch = async (input, init) => {
          const requestUrl =
            typeof input === 'string'
              ? input
              : input instanceof Request
                ? input.url
                : String(input);

          if (requestUrl !== downloadUrl) {
            return originalFetch(input, init);
          }

          const encoder = new TextEncoder();
          return new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(encoder.encode(bodyChunks[0]));
                setTimeout(() => {
                  controller.enqueue(encoder.encode(bodyChunks[1]));
                  controller.close();
                }, 500);
              },
            }),
            {
              status: 200,
              headers: {
                'content-length': String(bodyChunks.join('').length),
                'content-type': 'application/json',
              },
            }
          );
        };
      },
      {
        bodyChunks: [firstDownloadChunk, secondDownloadChunk],
        downloadUrl: 'https://example.test/e2e-us-branded-foods.json',
      }
    );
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

    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await page.getByRole('button', { name: /open data sources/i }).click();

    await expect(page.getByTestId('data-sources-screen')).toBeVisible();
    await expect(page.getByText('Database licenses')).toBeVisible();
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

    await expect(page.getByTestId('download-progress-off-us')).toBeVisible();
    await expect(page.getByText(`Downloading... ${firstDownloadPercent}%`)).toBeVisible();
    await expect(page.getByText('Download complete')).toBeVisible();
    await expect(page.getByTestId('extraction-progress-off-us')).toBeVisible();
    await expect(page.getByText(/Extracting .* of 6,001 foods/)).toBeVisible();

    await expect(page.getByText('Installed food-seed-2026-06-10 (6,001 foods)')).toBeVisible();

    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('tab', { name: /diary/i }).first().click();
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('E2E Branded Cereal');

    await expect(page.getByText('E2E Branded Cereal', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /close food library/i }).click();
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: /open data sources/i }).click();
    await page.getByRole('button', { name: /remove united states branded food database/i }).click();

    await expect(page.getByText('Installed food-seed-2026-06-10 (6,001 foods)')).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /download united states branded food database/i })
    ).toBeVisible();

    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('tab', { name: /diary/i }).first().click();
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('E2E Branded Cereal');

    await expect(page.getByText('E2E Branded Cereal', { exact: true })).toHaveCount(0);
  });
});
