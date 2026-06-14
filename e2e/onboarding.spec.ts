import { test, expect } from '@playwright/test';
import { createHash } from 'crypto';

test.describe('First-run onboarding', () => {
  test('sets an initial target, uses bundled seed foods, and does not repeat', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByLabel('First run onboarding')).toBeVisible();
    await expect(page.getByText('Calorie Tracker')).toBeVisible();
    await expect(page.getByText(/Breakfast, Lunch, Dinner, and Snacks/)).toBeVisible();
    await expect(page.getByLabel(/import seed foods during onboarding/i)).toHaveCount(0);

    await page
      .getByRole('textbox', { name: /onboarding daily calorie target input/i })
      .fill('1800');
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await expect(page.getByText('0% of 1800 kcal')).toBeVisible();

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await expect(page.getByRole('button', { name: /select banana, cavendish/i })).toHaveCount(0);
    await page.getByRole('textbox', { name: /search food databases/i }).fill('banana cavendish');
    await expect(
      page.getByRole('button', { name: /select banana, cavendish, peeled, raw/i })
    ).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await expect(page.getByText('0% of 1800 kcal')).toBeVisible();
  });

  test('can be skipped and stays skipped on reload', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /skip onboarding/i }).click();

    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /add your first meal/i })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /add your first meal/i })).toBeVisible();
  });

  test('suggests the country branded database after setup', async ({ page }) => {
    const databasePayload = JSON.stringify({ foods: [] });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'app-preferences',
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
            ],
          }),
        });
      }
    );

    await page.goto('/');
    await page
      .getByRole('textbox', { name: /onboarding daily calorie target input/i })
      .fill('1800');
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await expect(page.getByLabel('Country branded database suggestion')).toBeVisible();
    await expect(page.getByText('Add US branded foods')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /remind me later about branded food database/i })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /skip branded food database/i })).toBeVisible();

    await page.getByRole('button', { name: /open us branded food database/i }).click();

    await expect(page.getByTestId('data-sources-screen')).toBeVisible();
    await expect(page.getByText('Suggested for US')).toBeVisible();
    await expect(page.getByText('United States', { exact: true })).toBeVisible();
  });
});
