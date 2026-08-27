import { expect, test } from '@playwright/test';

test.describe('History month totals', () => {
  test('matches the Diary intake total when the day also has health burn', async ({ page }) => {
    await page.addInitScript(() => {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'month-total-food',
            name: 'Month total meal',
            caloriesPer100g: 600,
            proteinPer100g: 20,
            carbsPer100g: 60,
            fatPer100g: 15,
            servingSizeG: null,
            barcode: null,
            source: 'user',
            createdAt: `${date}T07:00:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'month-total-entry',
            foodId: 'month-total-food',
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: `${date}T08:00:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:burn-entries',
        JSON.stringify([
          {
            id: 'month-total-health-burn',
            name: 'Health burn',
            date,
            durationMinutes: 30,
            caloriesBurned: 175,
            createdAt: `${date}T12:00:00.000Z`,
            sourceType: 'synced_active_calories',
            sourceName: 'Health Connect',
          },
        ])
      );
    });

    await page.goto('/');
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('600');

    const today = new Date();
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();

    await expect(page.getByTestId(`history-month-day-${date}`)).toHaveAccessibleName(
      /600 kcal consumed/
    );
  });
});
