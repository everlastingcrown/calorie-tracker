import { expect, test } from '@playwright/test';

test.describe('Planning AI prompt', () => {
  test('copies a selectable, history-aware prompt without sending data', async ({
    context,
    page,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(() => {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(
        2,
        '0'
      )}-${String(today.getDate()).padStart(2, '0')}`;

      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'prompt-oats',
            name: 'Prompt oats',
            caloriesPer100g: 200,
            proteinPer100g: 10,
            carbsPer100g: 30,
            fatPer100g: 5,
            servingSizeG: null,
            barcode: null,
            source: 'usda',
            createdAt: `${date}T00:00:00.000Z`,
          },
          {
            id: 'prompt-yoghurt',
            name: 'Prompt yoghurt',
            caloriesPer100g: 100,
            proteinPer100g: 8,
            carbsPer100g: 10,
            fatPer100g: 2,
            servingSizeG: null,
            barcode: null,
            source: 'branded_database',
            countryCode: 'AU',
            createdAt: `${date}T00:00:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'prompt-breakfast',
            foodId: 'prompt-oats',
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: `${date}T08:00:00.000Z`,
          },
          {
            id: 'prompt-snack',
            foodId: 'prompt-yoghurt',
            date,
            mealType: 'snack',
            quantityG: 150,
            createdAt: `${date}T15:00:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'prompt-target',
            calories: 1800,
            maintenanceCalories: 2200,
            macroTargetMode: 'grams',
            proteinG: 140,
            carbsG: 180,
            fatG: 60,
            effectiveFrom: date,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:installed-food-databases',
        JSON.stringify([
          {
            id: 'au-branded',
            countryCode: 'AU',
            countryName: 'Australia',
            version: '2026-07',
            foodCount: 50000,
            source: 'Open Food Facts',
            license: 'ODbL',
            sha256: 'abc',
            sizeBytes: 1000,
            installedAt: `${date}T00:00:00.000Z`,
            updatedAt: `${date}T00:00:00.000Z`,
          },
        ])
      );
    });

    await page.goto('/');
    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();

    await expect(page.getByRole('button', { name: /open ai prompt options/i })).toBeVisible();
    await page.getByRole('button', { name: /open ai prompt options/i }).click();
    await expect(page.getByTestId('planning-prompt-modal')).toBeVisible();
    await expect(page.getByRole('button', { name: /copy summary ai prompt/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /copy detailed ai prompt/i })).toBeVisible();
    await expect(page.getByText(/app only copies this data/i)).toBeVisible();

    await page.getByRole('button', { name: /copy standard ai prompt/i }).click();

    await expect(page.getByRole('alert')).toContainText('Standard AI prompt copied to clipboard');
    const clipboard = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboard).toContain('| Date | Total cals | Target / baseline |');
    expect(clipboard).toContain('350 kcal | 1800 / 2200 kcal | P 140g, C 180g, F 60g');
    expect(clipboard).toContain('Breakfast: Prompt oats');
    expect(clipboard).toContain('Snacks: Prompt yoghurt');
    expect(clipboard).toContain('Australia branded database (Open Food Facts');
    expect(clipboard).toContain('third-party Chatbot');
    expect(clipboard).toContain('not the app’s');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();
    await page.getByRole('button', { name: /open ai prompt options/i }).click();
    await expect(page.getByTestId('planning-prompt-modal')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
  });
});
