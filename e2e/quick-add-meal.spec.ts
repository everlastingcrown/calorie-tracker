import { test, expect } from '@playwright/test';
import { openQuickAddMealFromRadial } from './helpers/diaryActions';

function localDate(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

test.describe('Quick Add Meal', () => {
  test('shows meal previews without an overflow action when they fit', async ({ page }) => {
    const previousDate = localDate(-1);
    await page.addInitScript(
      ({ date }) => {
        const foods = Array.from({ length: 7 }, (_, index) => ({
          id: `preview-food-${index}`,
          name:
            index === 0
              ? 'Eggs, scrambled'
              : index === 1
                ? 'Cheese, cheddar, sharp'
                : `Preview Food ${index}`,
          caloriesPer100g: 100,
          proteinPer100g: 0,
          carbsPer100g: 0,
          fatPer100g: 0,
          servingSizeG: null,
          barcode: null,
          source: 'user',
          createdAt: `${date}T07:00:00.000Z`,
        }));
        const entries = [
          ...foods.map((food, index) => ({
            id: `preview-entry-${index}`,
            foodId: food.id,
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: `${date}T07:00:00.000Z`,
          })),
          {
            id: 'duplicate',
            foodId: foods[0].id,
            date,
            mealType: 'breakfast',
            quantityG: 50,
            createdAt: `${date}T08:00:00.000Z`,
          },
          ...(['lunch', 'dinner', 'snack'] as const).map((mealType) => ({
            id: `other-${mealType}`,
            foodId: foods[0].id,
            date,
            mealType,
            quantityG: 100,
            createdAt: `${date}T12:00:00.000Z`,
          })),
        ];
        window.localStorage.setItem('calorie-tracker:foods', JSON.stringify(foods));
        window.localStorage.setItem('calorie-tracker:diary-entries', JSON.stringify(entries));
      },
      { date: previousDate }
    );

    await page.goto('/');
    await page
      .getByRole('tab', { name: /Settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: 'Use Dark theme' }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('tab', { name: /Diary/i }).first().click();
    const breakfast = page.getByTestId('meal-section-breakfast');
    await expect(breakfast.getByLabel('Repeat this meal')).toHaveCount(1);
    await expect(breakfast.getByText('Eggs, scrambled', { exact: true })).toBeVisible();
    await expect(breakfast.getByText('Cheese, cheddar, sharp', { exact: true })).toBeVisible();
    await expect(breakfast.getByText('Eggs, scrambled, Cheese, cheddar, sharp')).toHaveCount(0);
    await expect(breakfast.getByText('+2 more foods')).toBeVisible();
    await expect(breakfast.getByRole('button', { name: /more Eat Again meals/i })).toHaveCount(0);

    await openQuickAddMealFromRadial(page);
    await expect(page.getByText('Eat again', { exact: true })).toBeVisible();
    await expect(page.getByTestId('eat-again-meal')).toHaveCount(4);
    const breakfastMeal = page.getByTestId('eat-again-meal').filter({ hasText: 'Eggs, scrambled' });
    await expect(
      breakfastMeal.getByText('Eggs, scrambled (150 grams)', { exact: true })
    ).toBeVisible();
    await expect(
      breakfastMeal.getByText('Cheese, cheddar, sharp (100g)', { exact: true })
    ).toBeVisible();
    await expect(
      breakfastMeal.getByRole('listitem', { name: 'Eggs, scrambled (150 grams)' })
    ).toBeVisible();
    await expect(
      breakfastMeal.getByRole('listitem', { name: 'Cheese, cheddar, sharp (100g)' })
    ).toBeVisible();
    await expect(page.getByText('+2 more foods').last()).toBeVisible();
    await expect(page.getByLabel('View full history')).toHaveCount(0);
  });

  test('opens the remaining Eat Again meals from a diary preview and replays one', async ({
    page,
  }) => {
    const dates = [1, 2, 3, 4].map((daysAgo) => localDate(-daysAgo));
    await page.addInitScript(
      ({ dates }) => {
        const foods = dates.map((date, index) => ({
          id: `repeat-food-${index}`,
          name: `Repeat Food ${index}`,
          caloriesPer100g: 100,
          proteinPer100g: 0,
          carbsPer100g: 0,
          fatPer100g: 0,
          servingSizeG: 100,
          barcode: null,
          source: 'user',
          createdAt: `${date}T07:00:00.000Z`,
        }));
        const entries = dates.map((date, index) => ({
          id: `repeat-entry-${index}`,
          foodId: foods[index].id,
          date,
          mealType: 'breakfast',
          quantityG: 100,
          createdAt: `${date}T07:00:00.000Z`,
        }));
        window.localStorage.setItem('calorie-tracker:foods', JSON.stringify(foods));
        window.localStorage.setItem('calorie-tracker:diary-entries', JSON.stringify(entries));
      },
      { dates }
    );

    await page.goto('/');
    const breakfast = page.getByTestId('meal-section-breakfast');
    await expect(breakfast.getByLabel('Repeat this meal')).toHaveCount(3);
    await breakfast.getByRole('button', { name: 'View more Eat Again meals' }).click();
    await expect(page).not.toHaveURL(/history/);
    await expect(page.getByText('Eat again', { exact: true })).toBeVisible();
    await expect(page.getByTestId('eat-again-meal')).toHaveCount(4);
    await page.getByTestId('eat-again-meal').filter({ hasText: 'Repeat Food 3' }).click();
    await page.getByRole('button', { name: 'Add repeated meal to diary' }).click();
    await expect(breakfast.getByText('Repeat Food 3')).toBeVisible();
  });

  test('logs a cached recent meal from the add radial', async ({ page }) => {
    await page.addInitScript(
      ({ previousDate }) => {
        window.localStorage.setItem(
          'calorie-tracker:foods',
          JSON.stringify([
            {
              id: 'quick-meal-oats',
              name: 'Quick Meal Oats',
              caloriesPer100g: 180,
              proteinPer100g: 6,
              carbsPer100g: 30,
              fatPer100g: 4,
              servingSizeG: 100,
              servingQuantity: 100,
              servingUnit: 'g',
              barcode: null,
              source: 'user',
              createdAt: `${previousDate}T07:00:00.000Z`,
            },
            {
              id: 'quick-meal-toast',
              name: 'Quick Meal Toast',
              caloriesPer100g: 250,
              proteinPer100g: 8,
              carbsPer100g: 45,
              fatPer100g: 3,
              servingSizeG: 40,
              servingQuantity: 1,
              servingUnit: 'serving',
              servingSizes: [
                {
                  description: '1 slice (40 g)',
                  grams: 40,
                  quantity: 1,
                  unit: 'serving',
                  quality: 'high',
                  confidence: 1,
                },
                {
                  description: '2 slices (80 g)',
                  grams: 80,
                  quantity: 1,
                  unit: 'serving',
                  quality: 'high',
                  confidence: 1,
                },
              ],
              barcode: null,
              source: 'branded_database',
              createdAt: `${previousDate}T07:00:00.000Z`,
            },
          ])
        );
        window.localStorage.setItem(
          'calorie-tracker:diary-entries',
          JSON.stringify([
            {
              id: 'previous-quick-meal-oats',
              foodId: 'quick-meal-oats',
              date: previousDate,
              mealType: 'breakfast',
              quantityG: 150,
              servingQuantity: 150,
              servingUnit: 'g',
              createdAt: `${previousDate}T07:30:00.000Z`,
            },
            {
              id: 'previous-quick-meal-toast',
              foodId: 'quick-meal-toast',
              date: previousDate,
              mealType: 'breakfast',
              quantityG: 40,
              servingQuantity: 1,
              servingUnit: 'serving',
              createdAt: `${previousDate}T07:31:00.000Z`,
            },
          ])
        );
        window.localStorage.setItem(
          'calorie-tracker:app-preferences',
          JSON.stringify({
            mealTypeTimeBuckets: [{ startTime: '00:00', endTime: '23:59', mealType: 'dinner' }],
          })
        );
      },
      { previousDate: localDate(-1) }
    );

    await page.goto('/');

    await openQuickAddMealFromRadial(page);
    await expect(page.getByText('Eat again', { exact: true })).toBeVisible();
    await page
      .getByTestId('eat-again-meal')
      .filter({ hasText: 'Quick Meal Oats' })
      .getByRole('button', { name: 'Repeat this meal' })
      .click();
    await expect(page.getByText('Confirm', { exact: true })).toBeVisible();
    const dinner = page.getByRole('button', { name: /^dinner$/i });
    const breakfast = page.getByRole('button', { name: /^breakfast$/i });
    await expect(dinner).toHaveClass(/bg-emerald-500/);
    await breakfast.click();
    await expect(breakfast).toHaveClass(/bg-emerald-500/);
    const oneSlice = page.getByRole('button', { name: /repeat quantity unit 1 slice/i });
    const twoSlices = page.getByRole('button', { name: /repeat quantity unit 2 slices/i });
    await expect(oneSlice).toHaveClass(/bg-emerald-500/);
    await expect(twoSlices).not.toHaveClass(/bg-emerald-500/);
    const toastQuantity = page.getByRole('textbox', {
      name: /repeat quantity for quick meal toast/i,
    });
    await toastQuantity.fill('1.5');
    await twoSlices.click();
    await expect(oneSlice).not.toHaveClass(/bg-emerald-500/);
    await expect(twoSlices).toHaveClass(/bg-emerald-500/);
    await expect(toastQuantity).toHaveValue('1.5');
    await expect(page.getByText('Total: 570 kcal')).toBeVisible();
    await toastQuantity.click();
    await toastQuantity.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await toastQuantity.press('0');
    await expect(toastQuantity).toHaveValue('0');
    await expect(page.getByText(/not included · 0 servings/i)).not.toBeVisible();
    await toastQuantity.pressSequentially('.5');
    await toastQuantity.press('Backspace');
    await toastQuantity.press('Backspace');
    await toastQuantity.press('Backspace');
    await expect(toastQuantity).toHaveValue('');
    await toastQuantity.pressSequentially('0.5');
    await toastQuantity.press('Tab');
    await expect(page.getByText(/not included · 0 servings/i)).not.toBeVisible();
    await page.getByRole('button', { name: /remove quick meal toast from repeated meal/i }).click();
    await expect(page.getByText(/not included · 0 servings/i)).toBeVisible();
    await expect(
      page.getByRole('button', { name: /include quick meal toast in repeated meal/i })
    ).toBeVisible();
    await page.getByRole('button', { name: /include quick meal toast in repeated meal/i }).click();
    await expect(page.getByText(/not included · 0 servings/i)).not.toBeVisible();
    await expect(
      page.getByRole('textbox', { name: /repeat quantity for quick meal toast/i })
    ).toHaveValue('1');
    await toastQuantity.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await toastQuantity.pressSequentially('0.5');
    await page.getByRole('button', { name: /add repeated meal to diary/i }).click();

    const breakfastSection = page.getByTestId('meal-section-breakfast');
    await expect(breakfastSection.getByText('Quick Meal Oats').first()).toBeVisible();
    await expect(breakfastSection.getByText(/270 kcal/).first()).toBeVisible();
    await expect(breakfastSection.getByText('Quick Meal Toast').first()).toBeVisible();
    await expect(breakfastSection.getByText(/0.5x 1 slice \(40 g\)/).first()).toBeVisible();
  });
});
