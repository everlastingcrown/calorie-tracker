import { test, expect } from '@playwright/test';

test('Foods dialog shares source serving selection, macros and validation with diary edit', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'calorie-tracker:foods',
      JSON.stringify([
        {
          id: 'shared-macro-bar',
          name: 'Shared Macro Bar',
          caloriesPer100g: 400,
          proteinPer100g: 20,
          carbsPer100g: 40,
          fatPer100g: 12,
          servingSizeG: 50,
          servingQuantity: 1,
          servingUnit: 'serving',
          servingDescription: '1 regular bar',
          servingWeightsG: { serving: 50 },
          servingSizes: [
            { grams: 14, quantity: 1, unit: 'bar', description: '1 mini bar', quality: 'high' },
            { grams: 50, quantity: 1, unit: 'bar', description: '1 regular bar', quality: 'high' },
          ],
          barcode: null,
          source: 'branded_database',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ])
    );
  });
  await page.goto('/search');
  await page.getByRole('button', { name: 'Log Shared Macro Bar' }).click();
  const nutrition = page.getByTestId('quick-add-food-serving-nutrition');
  await expect(nutrition).toContainText('200 kcal');
  await expect(nutrition).toContainText('P 10g · C 20g · F 6g');
  await expect(
    page.getByRole('button', { name: /Quantity unit 1 regular bar.*selected/ })
  ).toBeVisible();
  await page.getByRole('button', { name: /Quantity unit 1 mini bar/ }).click();
  await page.getByRole('textbox', { name: 'Food quantity' }).fill('2');
  await expect(nutrition).toContainText('112 kcal');
  await page.getByRole('button', { name: /Quantity unit g,/ }).click();
  await expect(page.getByRole('textbox', { name: 'Food quantity' })).toHaveValue('28');
  await page.getByRole('textbox', { name: 'Food quantity' }).fill('2abc');
  await expect(nutrition).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Food quantity' }).fill('28');
  await page.getByRole('button', { name: "Add to today's diary" }).click();
  await page.goto('/');
  await page.getByRole('button', { name: 'Edit Shared Macro Bar diary entry' }).click();
  await expect(page.getByTestId('edit-food-serving-nutrition')).toContainText('112 kcal');
  await expect(page.getByTestId('edit-food-serving-nutrition')).toContainText(
    'P 5.6g · C 11.2g · F 3.4g'
  );
});
