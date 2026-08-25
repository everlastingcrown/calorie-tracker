import { test, expect } from '@playwright/test';

test.describe('Quick-add food shortcut', () => {
  test('logs a recent food with the last serving from the diary screen', async ({ page }) => {
    await page.addInitScript(() => {
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      const yesterdayDate = yesterday.toISOString().slice(0, 10);
      const now = new Date().toISOString();

      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'shortcut-oats',
            name: 'Shortcut Oats With A Deliberately Long Food Name',
            caloriesPer100g: 200,
            proteinPer100g: 6,
            carbsPer100g: 32,
            fatPer100g: 4,
            servingSizeG: 100,
            servingQuantity: 100,
            servingUnit: 'g',
            barcode: null,
            source: 'user',
            quality: 'high',
            countryCode: 'US',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'favorite-coffee',
            name: 'Favorite Coffee',
            caloriesPer100g: 5,
            proteinPer100g: 0,
            carbsPer100g: 1,
            fatPer100g: 0,
            servingSizeG: 100,
            servingQuantity: 100,
            servingUnit: 'g',
            barcode: null,
            source: 'user',
            quality: 'medium',
            countryCode: 'US',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'previous-shortcut-oats',
            foodId: 'shortcut-oats',
            date: yesterdayDate,
            mealType: 'breakfast',
            quantityG: 150,
            servingQuantity: 150,
            servingUnit: 'g',
            createdAt: now,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:favoriteFoodIds',
        JSON.stringify(['favorite-coffee'])
      );
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          ...JSON.parse(window.localStorage.getItem('calorie-tracker:app-preferences') ?? '{}'),
          mealTypeTimeBuckets: [{ startTime: '00:00', endTime: '23:59', mealType: 'dinner' }],
        })
      );
    });

    await page.goto('/');

    const strip = page.getByTestId('quick-add-food-strip');
    await expect(strip.getByText('Quick Add', { exact: true })).toBeVisible();
    await expect(strip.getByRole('radio', { name: /quick-add to dinner/i })).toHaveClass(
      /bg-emerald-500/
    );
    await strip.getByRole('radio', { name: /quick-add to snacks/i }).click();
    await expect(page.getByText('Quick Add', { exact: true })).toHaveCount(1);
    const oatsShortcut = page.getByRole('button', { name: /quick-add shortcut oats/i });
    await expect(oatsShortcut).toBeVisible();
    await expect(page.getByRole('button', { name: /favorite shortcut oats/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /quick-add favorite coffee/i })).toBeVisible();
    const highQualityIndicator = strip.getByRole('button', { name: 'High food data quality' });
    await expect(highQualityIndicator).toHaveText('H');
    await expect(strip.getByRole('button', { name: 'Medium food data quality' })).toHaveText('M');

    const [shortcutChipBounds, indicatorBounds] = await Promise.all([
      highQualityIndicator.locator('..').boundingBox(),
      highQualityIndicator.boundingBox(),
    ]);
    expect(shortcutChipBounds).not.toBeNull();
    expect(indicatorBounds).not.toBeNull();
    expect(indicatorBounds!.y).toBeGreaterThanOrEqual(shortcutChipBounds!.y);
    expect(indicatorBounds!.x + indicatorBounds!.width).toBeLessThanOrEqual(
      shortcutChipBounds!.x + shortcutChipBounds!.width
    );
    await expect(strip).toHaveScreenshot('diary-quick-add-quality-indicators.png', {
      maxDiffPixelRatio: 0.015,
    });

    page.once('dialog', (dialog) => dialog.accept());
    await highQualityIndicator.click();

    await oatsShortcut.click({ delay: 600 });
    const fullNameSheet = page.getByTestId('quick-add-full-food-name');
    await expect(fullNameSheet).toContainText('Shortcut Oats With A Deliberately Long Food Name');
    await fullNameSheet.getByRole('button', { name: /close full food name/i }).click();

    await page.getByRole('button', { name: /collapse quick add foods/i }).click();
    await expect(page.getByRole('button', { name: /quick-add shortcut oats/i })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('button', { name: /expand quick add foods/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /quick-add shortcut oats/i })).toHaveCount(0);
    await page.getByRole('button', { name: /expand quick add foods/i }).click();
    await expect(oatsShortcut).toBeVisible();

    await page.getByRole('radio', { name: /quick-add to lunch/i }).click();
    await oatsShortcut.click();

    const lunchSection = page.getByTestId('meal-section-lunch');
    await expect(
      lunchSection.getByText('Shortcut Oats With A Deliberately Long Food Name')
    ).toBeVisible();
    await expect(lunchSection.getByRole('button', { name: /food data quality/i })).toHaveCount(0);
    await expect(lunchSection.getByText(/150 g/)).toBeVisible();
    await expect(lunchSection.getByText('300 kcal').first()).toBeVisible();
  });
});
