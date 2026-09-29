import { test, expect } from '@playwright/test';

test.describe('Diary section collapsing', () => {
  test('persists independent meal and exercise section state across dates and reloads', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const now = new Date().toISOString();

      if (!window.localStorage.getItem('calorie-tracker:app-preferences')) {
        window.localStorage.setItem(
          'calorie-tracker:app-preferences',
          JSON.stringify({
            units: 'imperial',
            measurementSystem: 'metric',
            theme: 'dark',
            countryCode: 'US',
            foodSeedVersionId: null,
            collapsedDiarySections: [],
          })
        );
      }
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'collapse-test-oats',
            name: 'Collapse Test Oats',
            caloriesPer100g: 200,
            proteinPer100g: 6,
            carbsPer100g: 32,
            fatPer100g: 4,
            servingSizeG: 100,
            servingQuantity: 100,
            servingUnit: 'g',
            barcode: null,
            source: 'user',
            countryCode: 'US',
            createdAt: now,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'collapse-test-entry',
            foodId: 'collapse-test-oats',
            date,
            mealType: 'breakfast',
            quantityG: 150,
            servingQuantity: 150,
            servingUnit: 'g',
            createdAt: now,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:burn-entries',
        JSON.stringify([
          {
            id: 'collapse-test-walk',
            name: 'Collapse Test Walk',
            date,
            durationMinutes: 30,
            caloriesBurned: 120,
            createdAt: now,
            sourceType: 'manual',
            syncedAt: null,
            sourceName: null,
          },
        ])
      );
    });

    await page.goto('/');

    const breakfast = page.getByTestId('meal-section-breakfast');
    const exercise = page.getByTestId('exercise-section');
    await expect(breakfast.getByText('Collapse Test Oats')).toBeVisible();
    await expect(exercise.getByText('Collapse Test Walk')).toBeVisible();
    await expect(exercise.getByRole('button', { name: 'Add exercise' })).toBeVisible();

    await page.getByRole('button', { name: 'Collapse Breakfast' }).click();
    await expect(breakfast.getByText('Collapse Test Oats')).toHaveCount(0);
    await expect(breakfast.getByText('1 item')).toBeVisible();
    await expect(breakfast.getByText('300 kcal')).toBeVisible();
    await expect(exercise.getByText('Collapse Test Walk')).toBeVisible();

    await page.getByRole('button', { name: 'Previous day' }).click();
    await expect(page.getByTestId('diary-date-label')).toHaveText('Yesterday');
    await expect(page.getByRole('button', { name: 'Expand Breakfast' })).toBeVisible();
    await page.getByRole('button', { name: 'Next day' }).click();
    await expect(page.getByTestId('diary-date-label')).toHaveText('Today');
    await expect(breakfast.getByText('Collapse Test Oats')).toHaveCount(0);

    await page.getByRole('button', { name: 'Collapse Exercise' }).click();
    await expect(exercise.getByText('Collapse Test Walk')).toHaveCount(0);
    await expect(exercise.getByText('1 item')).toBeVisible();
    await expect(exercise.getByText('+120 kcal')).toBeVisible();
    await exercise.getByRole('button', { name: 'Add exercise' }).click();
    await expect(page.getByText('Log calorie burn without a fitness device')).toBeVisible();
    await page.getByText('Cancel', { exact: true }).click();
    await expect(page.getByRole('button', { name: 'Expand Exercise' })).toBeVisible();

    await page.reload();

    await expect(page.getByRole('button', { name: 'Expand Breakfast' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Expand Exercise' })).toBeVisible();
    await expect(breakfast.getByText('Collapse Test Oats')).toHaveCount(0);
    await expect(exercise.getByText('Collapse Test Walk')).toHaveCount(0);
  });
});
