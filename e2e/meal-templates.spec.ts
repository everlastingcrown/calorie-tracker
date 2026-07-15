import { test, expect } from '@playwright/test';

test.describe('Meal templates', () => {
  test('logs a saved meal with serving-based quantity adjustments', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'template-protein-bar',
            name: 'Template Protein Bar',
            caloriesPer100g: 400,
            proteinPer100g: 20,
            carbsPer100g: 40,
            fatPer100g: 12,
            servingSizeG: 45,
            servingQuantity: 1,
            servingUnit: 'serving',
            servingDescription: '1 bar (45 g)',
            servingWeightsG: { serving: 45 },
            barcode: null,
            source: 'branded_database',
            countryCode: 'US',
            brandName: 'Paperclip Foods',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combos',
        JSON.stringify([
          {
            id: 'protein-snack',
            name: 'Protein Snack',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combo-items',
        JSON.stringify([
          {
            id: 'protein-snack-item',
            comboId: 'protein-snack',
            foodId: 'template-protein-bar',
            quantityG: 45,
            sortOrder: 0,
          },
        ])
      );
    });

    await page.goto('/');

    await page
      .getByTestId('meal-section-breakfast')
      .getByRole('button', { name: /more actions/i })
      .click();
    await page.getByRole('button', { name: /breakfast templates/i }).click();
    await expect(page.getByText('Breakfast Templates')).toBeVisible();
    await page.getByRole('button', { name: /edit protein snack/i }).click();
    await expect(
      page.getByRole('textbox', { name: /meal item quantity for template protein bar/i })
    ).toHaveValue('1');
    await expect(
      page.getByRole('button', { name: /meal item quantity unit 1 bar \(45 g\)/i })
    ).toBeVisible();
    await page
      .getByRole('textbox', { name: /meal item quantity for template protein bar/i })
      .fill('1.5');
    await page.getByRole('button', { name: /save meal/i }).click();
    await page.getByRole('button', { name: /log protein snack to breakfast/i }).click();
    await expect(
      page.getByRole('textbox', { name: /servings for saved meal protein snack/i })
    ).toHaveValue('1');
    await page.getByRole('button', { name: /^add to diary$/i }).click();

    await expect(page.getByText('Template Protein Bar').first()).toBeVisible();
    await expect(page.getByText(/1.5 serving/).first()).toBeVisible();
    await expect(page.getByText('270 kcal intake')).toBeVisible();
  });

  test('scales a meal template by serving count when logging from a meal slot', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'template-protein-bar',
            name: 'Template Protein Bar',
            caloriesPer100g: 400,
            proteinPer100g: 20,
            carbsPer100g: 40,
            fatPer100g: 12,
            servingSizeG: 45,
            servingQuantity: 1,
            servingUnit: 'serving',
            servingDescription: '1 bar (45 g)',
            servingWeightsG: { serving: 45 },
            barcode: null,
            source: 'branded_database',
            countryCode: 'US',
            brandName: 'Paperclip Foods',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combos',
        JSON.stringify([
          {
            id: 'protein-snack',
            name: 'Protein Snack',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combo-items',
        JSON.stringify([
          {
            id: 'protein-snack-item',
            comboId: 'protein-snack',
            foodId: 'template-protein-bar',
            quantityG: 45,
            sortOrder: 0,
          },
        ])
      );
    });

    await page.goto('/');

    await page
      .getByTestId('meal-section-breakfast')
      .getByRole('button', { name: /more actions/i })
      .click();
    await page.getByRole('button', { name: /breakfast templates/i }).click();
    await page.getByRole('button', { name: /log protein snack to breakfast/i }).click();
    await page.getByRole('textbox', { name: /servings for saved meal protein snack/i }).fill('0.5');
    await expect(
      page.getByRole('textbox', { name: /saved meal quantity for template protein bar/i })
    ).toHaveValue('0.5');
    await expect(page.getByText('Total: 90 kcal')).toBeVisible();
    await page.getByRole('button', { name: /^add to diary$/i }).click();

    await expect(page.getByText('Template Protein Bar').first()).toBeVisible();
    await expect(page.getByText(/0.5 serving/).first()).toBeVisible();
    await expect(page.getByText('90 kcal intake')).toBeVisible();
  });

  test('allows individual item serving adjustments before logging a template', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'template-protein-bar',
            name: 'Template Protein Bar',
            caloriesPer100g: 400,
            proteinPer100g: 20,
            carbsPer100g: 40,
            fatPer100g: 12,
            servingSizeG: 45,
            servingQuantity: 1,
            servingUnit: 'serving',
            servingDescription: '1 bar (45 g)',
            servingWeightsG: { serving: 45 },
            barcode: null,
            source: 'branded_database',
            countryCode: 'US',
            brandName: 'Paperclip Foods',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combos',
        JSON.stringify([
          {
            id: 'protein-snack',
            name: 'Protein Snack',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combo-items',
        JSON.stringify([
          {
            id: 'protein-snack-item',
            comboId: 'protein-snack',
            foodId: 'template-protein-bar',
            quantityG: 45,
            sortOrder: 0,
          },
        ])
      );
    });

    await page.goto('/');

    await page
      .getByTestId('meal-section-breakfast')
      .getByRole('button', { name: /more actions/i })
      .click();
    await page.getByRole('button', { name: /breakfast templates/i }).click();
    await page.getByRole('button', { name: /log protein snack to breakfast/i }).click();
    await page
      .getByRole('textbox', { name: /saved meal quantity for template protein bar/i })
      .fill('2');
    await expect(page.getByText('Total: 360 kcal')).toBeVisible();
    await page.getByRole('button', { name: /^add to diary$/i }).click();

    await expect(page.getByText('Template Protein Bar').first()).toBeVisible();
    await expect(page.getByText(/2 serving/).first()).toBeVisible();
    await expect(page.getByText('360 kcal intake')).toBeVisible();
  });

  test('remembers serving units per saved meal item', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'template-oats',
            name: 'Template Oats',
            caloriesPer100g: 100,
            proteinPer100g: 10,
            carbsPer100g: 60,
            fatPer100g: 8,
            servingSizeG: 240,
            servingQuantity: 1,
            servingUnit: 'cup',
            servingDescription: '1 cup (240 g)',
            servingWeightsG: { cup: 240 },
            barcode: null,
            source: 'branded_database',
            countryCode: 'US',
            brandName: 'Paperclip Foods',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combos',
        JSON.stringify([
          {
            id: 'cup-breakfast',
            name: 'Cup Breakfast',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
          {
            id: 'gram-breakfast',
            name: 'Gram Breakfast',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combo-items',
        JSON.stringify([
          {
            id: 'cup-breakfast-item',
            comboId: 'cup-breakfast',
            foodId: 'template-oats',
            quantityG: 240,
            servingQuantity: 1,
            servingUnit: 'cup',
            sortOrder: 0,
          },
          {
            id: 'gram-breakfast-item',
            comboId: 'gram-breakfast',
            foodId: 'template-oats',
            quantityG: 240,
            servingQuantity: 240,
            servingUnit: 'g',
            sortOrder: 0,
          },
        ])
      );
    });

    await page.goto('/');

    await page
      .getByTestId('meal-section-breakfast')
      .getByRole('button', { name: /more actions/i })
      .click();
    await page.getByRole('button', { name: /breakfast templates/i }).click();
    await page.getByRole('button', { name: /log cup breakfast to breakfast/i }).click();
    await expect(
      page.getByRole('textbox', { name: /saved meal quantity for template oats/i })
    ).toHaveValue('1');
    await page.getByRole('button', { name: /^add to diary$/i }).click();

    await expect(page.getByText(/1 cup/).first()).toBeVisible();

    await page
      .getByTestId('meal-section-breakfast')
      .getByRole('button', { name: /more actions/i })
      .click();
    await page.getByRole('button', { name: /breakfast templates/i }).click();
    await page.getByRole('button', { name: /log gram breakfast to breakfast/i }).click();
    await expect(
      page.getByRole('textbox', { name: /saved meal quantity for template oats/i })
    ).toHaveValue('240');
    await page.getByRole('button', { name: /^add to diary$/i }).click();

    await expect(page.getByText(/240 g/).first()).toBeVisible();
  });

  test('saves a diary meal as a template and logs edited item servings', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await page.goto('/');

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();
    await page.getByPlaceholder(/chicken breast/i).fill('Template Oats');
    await page.getByPlaceholder(/e.g. 350/i).fill('300');
    await page.getByPlaceholder('100').last().fill('100');
    await page.getByText('Add to diary').last().click();

    await expect(page.getByText('Template Oats').first()).toBeVisible();
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();
    await page.getByPlaceholder(/chicken breast/i).fill('Template Toast');
    await page.getByPlaceholder(/e.g. 350/i).fill('100');
    await page.getByPlaceholder('100').last().fill('100');
    await page.getByText('Add to diary').last().click();

    await expect(page.getByText('Template Toast').first()).toBeVisible();
    await page
      .getByTestId('meal-section-breakfast')
      .getByRole('button', { name: /more actions/i })
      .click();
    await page.getByRole('button', { name: /save breakfast as template/i }).click();
    await page.getByRole('textbox', { name: /meal name input/i }).fill('Regular Breakfast');
    await page.getByRole('button', { name: /remove template toast from meal template/i }).click();
    await expect(
      page.getByRole('textbox', { name: /meal item quantity for template toast/i })
    ).toHaveCount(0);
    const itemQuantityInput = page.getByRole('textbox', {
      name: /meal item quantity for template oats/i,
    });
    await itemQuantityInput.click();
    const itemQuantityBox = await itemQuantityInput.boundingBox();
    expect(itemQuantityBox).not.toBeNull();
    expect(itemQuantityBox!.y).toBeGreaterThanOrEqual(0);
    expect(itemQuantityBox!.y + itemQuantityBox!.height).toBeLessThanOrEqual(640);
    await itemQuantityInput.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await itemQuantityInput.press('Backspace');
    await expect(itemQuantityInput).toHaveValue('');
    await expect(page.getByRole('button', { name: /save meal/i })).toBeEnabled();
    await itemQuantityInput.pressSequentially('50');
    await expect(itemQuantityInput).toHaveValue('50');
    await page.getByText('Save Meal').click();
    await expect(page.getByText('Regular Breakfast').first()).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const items = JSON.parse(
            window.localStorage.getItem('calorie-tracker:meal-combo-items') ?? '[]'
          );
          return items.some((item: { foodId: string }) => item.foodId === 'template-toast');
        })
      )
      .toBe(false);
    await page.getByText('Close').click();

    await page.getByRole('button', { name: /previous day/i }).click();
    await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();
    await page
      .getByTestId('meal-section-breakfast')
      .getByRole('button', { name: /more actions/i })
      .click();
    await page.getByRole('button', { name: /breakfast templates/i }).click();
    await expect(page.getByText('Breakfast Templates')).toBeVisible();
    await page.getByRole('button', { name: /log regular breakfast to breakfast/i }).click();
    await page.getByRole('button', { name: /^add to diary$/i }).click();

    await expect(page.getByText('Template Oats').first()).toBeVisible();
    await expect(page.getByText(/50 g/).first()).toBeVisible();
    await expect(page.getByText('150 kcal').first()).toBeVisible();
  });

  test('removes items when editing a template', async ({ page }) => {
    await page.addInitScript(() => {
      const food = (id: string, name: string) => ({
        id,
        name,
        caloriesPer100g: 100,
        proteinPer100g: 0,
        carbsPer100g: 0,
        fatPer100g: 0,
        servingSizeG: 100,
        servingQuantity: 1,
        servingUnit: 'serving',
        servingWeightsG: { serving: 100 },
        barcode: null,
        source: 'user',
        createdAt: '2026-01-01T00:00:00.000Z',
      });
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          food('template-eggs', 'Template Eggs'),
          food('template-toast', 'Template Toast'),
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combos',
        JSON.stringify([
          {
            id: 'breakfast-pair',
            name: 'Breakfast Pair',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combo-items',
        JSON.stringify([
          {
            id: 'eggs-item',
            comboId: 'breakfast-pair',
            foodId: 'template-eggs',
            quantityG: 100,
            servingQuantity: 1,
            servingUnit: 'serving',
            sortOrder: 0,
          },
          {
            id: 'toast-item',
            comboId: 'breakfast-pair',
            foodId: 'template-toast',
            quantityG: 100,
            servingQuantity: 1,
            servingUnit: 'serving',
            sortOrder: 1,
          },
        ])
      );
    });

    await page.goto('/');
    await page
      .getByTestId('meal-section-breakfast')
      .getByRole('button', { name: /more actions/i })
      .click();
    await page.getByRole('button', { name: /breakfast templates/i }).click();
    await page.getByRole('button', { name: /edit breakfast pair/i }).click();
    await page.getByRole('button', { name: /remove template toast from meal template/i }).click();
    await expect(page.getByText(/not included · 0 servings/i)).toHaveCount(0);
    await expect(
      page.getByRole('textbox', { name: /meal item quantity for template toast/i })
    ).toHaveCount(0);
    await page.getByRole('button', { name: /save meal/i }).click();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const items = JSON.parse(
            window.localStorage.getItem('calorie-tracker:meal-combo-items') ?? '[]'
          );
          return items.some((item: { foodId: string }) => item.foodId === 'template-toast');
        })
      )
      .toBe(false);
    await page.getByRole('button', { name: /edit breakfast pair/i }).click();
    await expect(
      page.getByRole('textbox', { name: /meal item quantity for template toast/i })
    ).toHaveCount(0);
  });
});
