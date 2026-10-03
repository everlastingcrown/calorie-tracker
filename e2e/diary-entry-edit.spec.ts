import { test, expect } from '@playwright/test';

async function longPress(
  page: import('@playwright/test').Page,
  target: import('@playwright/test').Locator
) {
  await target.hover();
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.up();
}

async function addCustomFoodToDiary(
  page: import('@playwright/test').Page,
  name: string,
  calories: string,
  quantity: string
) {
  await page.getByRole('button', { name: /add food to diary/i }).click();
  await page.getByRole('button', { name: /create new food manually/i }).click();
  await page.getByRole('textbox', { name: /food name/i }).fill(name);
  await page.getByRole('textbox', { name: /calories/i }).fill(calories);
  await page.getByRole('textbox', { name: /^quantity$/i }).fill(quantity);
  await page.getByText('Add to diary').click();
}

test.describe('Diary entry editing', () => {
  test('toggles Open Food Facts product information on long press without opening edit', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const today = new Date();
      const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const food = {
        id: 'off-diary-food',
        name: 'Long Press Cereal',
        caloriesPer100g: 380,
        proteinPer100g: 8,
        carbsPer100g: 72,
        fatPer100g: 6,
        servingSizeG: 40,
        barcode: '737628064502',
        source: 'openfoodfacts',
        countryCode: 'US',
        license: 'ODbL',
        createdAt,
      };

      window.localStorage.setItem('calorie-tracker:foods', JSON.stringify([food]));
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'off-diary-entry',
            foodId: food.id,
            date: localDate,
            mealType: 'breakfast',
            quantityG: 40,
            createdAt,
          },
        ])
      );
    });

    await page.goto('/');

    const diaryEntry = page.getByRole('button', {
      name: /edit long press cereal diary entry/i,
    });
    await longPress(page, diaryEntry);

    await expect(page.getByText('Source: Open Food Facts (US, ODbL)')).toBeVisible();
    await expect(
      page.getByRole('link', { name: /open long press cereal on open food facts/i })
    ).toBeVisible();
    await expect(page.getByRole('textbox', { name: /edit food search/i })).toHaveCount(0);

    await longPress(page, diaryEntry);
    await expect(page.getByText('Source: Open Food Facts (US, ODbL)')).toHaveCount(0);

    await diaryEntry.click();
    await expect(page.getByRole('textbox', { name: /edit food search/i })).toBeVisible();
  });

  test('does not show quick-add foods as edit suggestions', async ({ page }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const today = new Date();
      const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const editableFood = {
        id: 'editable-library-food',
        name: 'Editable library food',
        caloriesPer100g: 100,
        proteinPer100g: 0,
        carbsPer100g: 0,
        fatPer100g: 0,
        servingSizeG: 100,
        barcode: null,
        source: 'user',
        createdAt,
      };

      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          editableFood,
          {
            ...editableFood,
            id: 'hidden-quick-add-food',
            name: 'Hidden quick-add food',
            source: 'quick_add',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'editable-library-entry',
            foodId: editableFood.id,
            date: localDate,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt,
          },
        ])
      );
    });

    await page.goto('/');
    await page.getByRole('button', { name: /edit editable library food diary entry/i }).click();

    await expect(page.getByRole('textbox', { name: /edit food search/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /use hidden quick-add food/i })).toHaveCount(0);

    await page.getByRole('textbox', { name: /edit food search/i }).fill('Hidden quick-add');
    await expect(page.getByRole('button', { name: /use hidden quick-add food/i })).toHaveCount(0);
  });

  test('edits a quick-add entry without entering the library food edit flow', async ({ page }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const today = new Date();
      const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const quickAddFood = {
        id: 'editable-quick-add-food',
        name: 'Editable quick add',
        caloriesPer100g: 225,
        proteinPer100g: 0,
        carbsPer100g: 0,
        fatPer100g: 0,
        servingSizeG: 100,
        servingQuantity: 100,
        servingUnit: 'g',
        servingDescription: '100 g',
        barcode: null,
        source: 'quick_add',
        createdAt,
      };

      window.localStorage.setItem('calorie-tracker:foods', JSON.stringify([quickAddFood]));
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'editable-quick-add-entry',
            foodId: quickAddFood.id,
            date: localDate,
            mealType: 'snack',
            quantityG: 100,
            servingQuantity: 100,
            servingUnit: 'g',
            createdAt,
          },
        ])
      );
    });

    await page.goto('/');
    await page.getByRole('button', { name: /edit editable quick add diary entry/i }).click();

    await expect(page.getByText('Quick Add · calories only')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /edit quick add calories/i })).toHaveValue(
      '225'
    );
    await expect(page.getByRole('textbox', { name: /edit food search/i })).toHaveCount(0);
    await expect(page.getByRole('textbox', { name: /edit food quantity/i })).toHaveCount(0);
    await expect(page.getByText(/per 100g/i)).toHaveCount(0);

    await page.getByRole('textbox', { name: /edit quick add calories/i }).fill('275');
    await page.getByRole('button', { name: /edit meal type dinner/i }).click();
    await page.getByRole('button', { name: /save diary entry changes/i }).click();

    await expect(page.getByText('275 kcal').first()).toBeVisible();
    await expect(page.getByText('Dinner').first()).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const foods = JSON.parse(window.localStorage.getItem('calorie-tracker:foods') ?? '[]');
          const entries = JSON.parse(
            window.localStorage.getItem('calorie-tracker:diary-entries') ?? '[]'
          );
          return {
            food: foods.find((food: { id: string }) => food.id === 'editable-quick-add-food'),
            entry: entries.find((entry: { id: string }) => entry.id === 'editable-quick-add-entry'),
          };
        })
      )
      .toMatchObject({
        food: { id: 'editable-quick-add-food', source: 'quick_add', caloriesPer100g: 275 },
        entry: { foodId: 'editable-quick-add-food', mealType: 'dinner', quantityG: 100 },
      });
  });

  test('opens and selects an edit suggestion quickly with a large food library', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const today = new Date();
      const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const targetFood = {
        id: 'edit-large-library-target',
        name: 'Edit Large Library Yogurt',
        caloriesPer100g: 100,
        proteinPer100g: 0,
        carbsPer100g: 0,
        fatPer100g: 0,
        servingSizeG: null,
        barcode: null,
        source: 'user',
        quality: 'high',
        createdAt,
      };
      const foods = [
        targetFood,
        ...Array.from({ length: 4_000 }, (_, index) => ({
          id: `edit-large-library-food-${index}`,
          name: `Edit Large Library Candidate ${String(index).padStart(3, '0')}`,
          caloriesPer100g: 80 + (index % 180),
          proteinPer100g: 0,
          carbsPer100g: 0,
          fatPer100g: 0,
          servingSizeG: null,
          barcode: null,
          source: 'branded_database',
          countryCode: index % 2 === 0 ? 'US' : 'AU',
          brandName: index % 3 === 0 ? 'Large Library Brand' : null,
          createdAt,
        })),
      ];

      window.localStorage.setItem('calorie-tracker:foods', JSON.stringify(foods));
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'edit-large-library-entry',
            foodId: targetFood.id,
            date: localDate,
            mealType: 'breakfast',
            quantityG: 100,
            servingQuantity: 100,
            servingUnit: 'g',
            createdAt,
          },
        ])
      );
    });

    await page.goto('/');

    await page.getByRole('button', { name: /edit edit large library yogurt diary entry/i }).click();

    await expect(page.getByRole('textbox', { name: /edit food search/i })).toBeVisible({
      timeout: 2000,
    });
    await expect(page.getByRole('button', { name: /^use /i })).toHaveCount(8);
    const targetSuggestion = page.getByRole('button', {
      name: /use edit large library yogurt/i,
    });
    await expect(
      targetSuggestion.getByRole('button', { name: 'High food data quality' })
    ).toHaveText('H');

    const editFoodSearch = page.getByRole('textbox', { name: /edit food search/i });
    const typingStartedAt = Date.now();
    await editFoodSearch.fill('Candidate 3999');
    await expect(editFoodSearch).toHaveValue('Candidate 3999');
    expect(Date.now() - typingStartedAt).toBeLessThan(1_000);
    await expect(
      page.getByRole('button', { name: /use edit large library candidate 3999/i })
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /use edit large library candidate 3999/i })
    ).toBeVisible({ timeout: 1_000 });

    await editFoodSearch.fill('');
    const alternative = page.getByRole('button', {
      name: /use edit large library candidate 021/i,
    });
    // Similarity ranking scores the full library before rendering suggestions.
    // Keep the interaction SLA below separate from the asynchronous ranking wait.
    await expect(alternative).toBeVisible({ timeout: 5_000 });
    const selectionStartedAt = Date.now();
    await alternative.click();
    await expect(alternative).toHaveClass(/bg-emerald-500/, { timeout: 750 });
    const selectionElapsedMs = Date.now() - selectionStartedAt;
    expect(selectionElapsedMs).toBeLessThan(1_000);
  });

  test('keeps a diary entry when delete confirmation is cancelled', async ({ page }) => {
    await page.goto('/');

    await addCustomFoodToDiary(page, 'Cancel Delete Toast', '125', '100');

    page.once('dialog', (dialog) => dialog.dismiss());
    await page.getByRole('button', { name: /remove cancel delete toast diary entry/i }).click();

    await expect(
      page.getByRole('button', { name: /edit cancel delete toast diary entry/i })
    ).toBeVisible();
    await expect(page.getByText(/entry removed/i)).toHaveCount(0);
  });

  test('restores a deleted diary entry with undo', async ({ page }) => {
    await page.goto('/');

    await addCustomFoodToDiary(page, 'Undo Delete Toast', '125', '100');

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /remove undo delete toast diary entry/i }).click();

    await expect(page.getByText(/entry removed/i)).toBeVisible();
    await expect(
      page.getByRole('button', { name: /edit undo delete toast diary entry/i })
    ).toHaveCount(0, { timeout: 500 });

    await page.getByRole('button', { name: /undo removing diary entry/i }).click();

    await expect(
      page.getByRole('button', { name: /edit undo delete toast diary entry/i })
    ).toBeVisible({ timeout: 500 });
    await expect(page.getByText('125 kcal').first()).toBeVisible();
  });

  test('updates the diary entry food, meal type, and quantity', async ({ page }) => {
    await page.goto('/');

    await addCustomFoodToDiary(page, 'Edit Source Oats', '190', '50');
    await addCustomFoodToDiary(page, 'Edit Target Yogurt', '180', '150');

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /remove edit target yogurt diary entry/i }).click();

    await expect(
      page.getByRole('button', { name: /edit edit target yogurt diary entry/i })
    ).toHaveCount(0);

    await page.getByRole('button', { name: /edit edit source oats diary entry/i }).click();
    await page.getByRole('textbox', { name: /edit food search/i }).fill('Target Yogurt');
    await page.getByRole('button', { name: /use edit target yogurt/i }).click();
    await page.getByRole('button', { name: /edit meal type dinner/i }).click();
    await page.getByRole('textbox', { name: /edit food quantity/i }).fill('200');
    await page.getByRole('button', { name: /save diary entry changes/i }).click();

    await expect(
      page.getByRole('button', { name: /edit edit target yogurt diary entry/i })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /edit edit source oats diary entry/i })
    ).toHaveCount(0);
    await expect(page.getByText('240 kcal').first()).toBeVisible();
    await expect(page.getByText('Dinner').first()).toBeVisible();
  });

  test('converts and remembers serving quantities using the canonical add controls', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const today = new Date();
      const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const food = {
        id: 'edit-serving-switch-bar',
        name: 'Edit Serving Switch Bar',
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
        createdAt,
      };

      window.localStorage.setItem('calorie-tracker:foods', JSON.stringify([food]));
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'edit-serving-switch-entry',
            foodId: food.id,
            date: localDate,
            mealType: 'snack',
            quantityG: 45,
            servingQuantity: 1,
            servingUnit: 'serving',
            createdAt,
          },
        ])
      );
    });

    await page.goto('/');

    await page.getByRole('button', { name: /edit edit serving switch bar diary entry/i }).click();
    await page.getByRole('textbox', { name: /edit food quantity/i }).fill('2.00');
    await page.getByRole('button', { name: /edit quantity unit g/i }).click();
    await expect(page.getByRole('textbox', { name: /edit food quantity/i })).toHaveValue('90');
    await expect(page.getByTestId('edit-food-serving-nutrition')).toContainText('360 kcal');

    await page.getByRole('button', { name: /edit quantity unit 1 bar \(45 g\)/i }).click();

    await expect(page.getByRole('textbox', { name: /edit food quantity/i })).toHaveValue('2.00');
    await expect(
      page.getByTestId('edit-food-serving-nutrition').getByText('360 kcal')
    ).toBeVisible();

    await page.getByRole('textbox', { name: /edit food quantity/i }).fill('3');
    await expect(
      page.getByTestId('edit-food-serving-nutrition').getByText('540 kcal')
    ).toBeVisible();
  });

  test('restores the original serving after viewing another food suggestion', async ({ page }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const today = new Date();
      const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const originalFood = {
        id: 'edit-original-serving-food',
        name: 'Original Serving Protein Bar',
        caloriesPer100g: 400,
        proteinPer100g: 20,
        carbsPer100g: 40,
        fatPer100g: 12,
        servingSizeG: 50,
        servingQuantity: 1,
        servingUnit: 'serving',
        servingDescription: '1 original bar (50 g)',
        servingWeightsG: { serving: 50 },
        barcode: null,
        source: 'branded_database',
        countryCode: 'US',
        createdAt,
      };
      const suggestionFood = {
        ...originalFood,
        id: 'edit-alternative-serving-food',
        name: 'Alternative Serving Protein Bar',
        servingSizeG: null,
        servingQuantity: null,
        servingUnit: null,
        servingDescription: null,
        servingWeightsG: null,
      };

      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([originalFood, suggestionFood])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'edit-original-serving-entry',
            foodId: originalFood.id,
            date: localDate,
            mealType: 'snack',
            quantityG: 125,
            servingQuantity: 2.5,
            servingUnit: 'serving',
            createdAt,
          },
        ])
      );
    });

    await page.goto('/');
    await page
      .getByRole('button', { name: /edit original serving protein bar diary entry/i })
      .click();

    await expect(page.getByRole('textbox', { name: /edit food quantity/i })).toHaveValue('2.5');
    await expect(
      page.getByRole('button', { name: /edit quantity unit 1 original bar \(50 g\).*selected/i })
    ).toBeVisible();

    await page
      .getByRole('textbox', { name: /edit food search/i })
      .fill('Alternative Serving Protein Bar');
    await page.getByRole('button', { name: /use alternative serving protein bar/i }).click();
    await expect(page.getByRole('textbox', { name: /edit food quantity/i })).toHaveValue('100');

    await page.getByRole('button', { name: /use original serving protein bar/i }).click();

    await expect(page.getByRole('textbox', { name: /edit food quantity/i })).toHaveValue('2.5');
    await expect(
      page.getByRole('button', { name: /edit quantity unit 1 original bar \(50 g\).*selected/i })
    ).toBeVisible();
    await expect(
      page.getByTestId('edit-food-serving-nutrition').getByText('500 kcal')
    ).toBeVisible();
  });

  test('selects and restores one source serving when multiple servings share a unit', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const today = new Date();
      const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const food = {
        id: 'edit-multiple-source-servings',
        name: 'Edit Multiple Source Servings',
        caloriesPer100g: 400,
        proteinPer100g: 20,
        carbsPer100g: 40,
        fatPer100g: 12,
        servingSizeG: 50,
        servingQuantity: 1,
        servingUnit: 'serving',
        servingDescription: '1 bar regular',
        servingWeightsG: { serving: 50 },
        servingSizes: [
          {
            grams: 14,
            quantity: 1,
            unit: 'bar',
            description: '1 bar mini',
            quality: 'high',
            confidence: 0.95,
          },
          {
            grams: 50,
            quantity: 1,
            unit: 'bar',
            description: '1 bar regular',
            quality: 'high',
            confidence: 0.95,
          },
        ],
        barcode: null,
        source: 'branded_database',
        countryCode: 'US',
        brandName: 'Paperclip Foods',
        createdAt,
      };

      window.localStorage.setItem('calorie-tracker:foods', JSON.stringify([food]));
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'edit-multiple-source-servings-entry',
            foodId: food.id,
            date: localDate,
            mealType: 'snack',
            quantityG: 50,
            servingQuantity: 1,
            servingUnit: 'serving',
            createdAt,
          },
        ])
      );
    });

    await page.goto('/');
    await page
      .getByRole('button', { name: /edit edit multiple source servings diary entry/i })
      .click();

    await expect(
      page.getByRole('button', { name: /edit quantity unit 1 bar regular.*selected/i })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /edit quantity unit 1 bar mini.*selected/i })
    ).toHaveCount(0);

    await page.getByRole('button', { name: /edit quantity unit 1 bar mini/i }).click();

    await expect(
      page.getByRole('button', { name: /edit quantity unit 1 bar mini.*selected/i })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /edit quantity unit 1 bar regular.*selected/i })
    ).toHaveCount(0);

    await page.getByRole('button', { name: /save diary entry changes/i }).click();
    await page
      .getByRole('button', { name: /edit edit multiple source servings diary entry/i })
      .click();

    await expect(
      page.getByRole('button', { name: /edit quantity unit 1 bar mini.*selected/i })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /edit quantity unit 1 bar regular.*selected/i })
    ).toHaveCount(0);
  });

  test('shows similar foods by default while editing a diary entry food', async ({ page }) => {
    await page.goto('/');

    await addCustomFoodToDiary(page, 'Zebra Snack', '100', '100');
    await addCustomFoodToDiary(page, 'Edit Similar Oats Original', '190', '50');
    await addCustomFoodToDiary(page, 'Edit Similar Oats Cinnamon', '195', '50');

    await page
      .getByRole('button', { name: /edit edit similar oats original diary entry/i })
      .click();

    await expect(page.getByRole('button', { name: /^use /i }).first()).toHaveAccessibleName(
      /use edit similar oats original/i
    );
    await expect(
      page.getByRole('button', { name: /use edit similar oats original/i })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /use edit similar oats cinnamon/i })
    ).toBeVisible();
  });

  test('shows brand names for branded diary rows and food suggestions', async ({ page }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const today = new Date();
      const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const foods = [
        {
          id: 'edit-brand-source',
          name: 'Chocolate Protein Bar',
          caloriesPer100g: 400,
          proteinPer100g: 20,
          carbsPer100g: 40,
          fatPer100g: 12,
          servingSizeG: 50,
          barcode: null,
          source: 'branded_database',
          brandName: 'Atlas Nutrition',
          createdAt,
        },
        {
          id: 'edit-brand-alternative',
          name: 'Chocolate Protein Bar',
          caloriesPer100g: 420,
          proteinPer100g: 22,
          carbsPer100g: 38,
          fatPer100g: 14,
          servingSizeG: 50,
          barcode: null,
          source: 'branded_database',
          brandName: 'Beacon Foods',
          createdAt,
        },
        {
          id: 'edit-generic-food',
          name: 'Generic Chocolate Snack',
          caloriesPer100g: 380,
          proteinPer100g: 10,
          carbsPer100g: 50,
          fatPer100g: 10,
          servingSizeG: 50,
          barcode: null,
          source: 'user',
          brandName: 'Hidden Generic Brand',
          createdAt,
        },
      ];

      window.localStorage.setItem('calorie-tracker:foods', JSON.stringify(foods));
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'edit-brand-entry',
            foodId: 'edit-brand-source',
            date: localDate,
            mealType: 'snack',
            quantityG: 50,
            servingQuantity: 50,
            servingUnit: 'g',
            createdAt,
          },
          {
            id: 'edit-generic-entry',
            foodId: 'edit-generic-food',
            date: localDate,
            mealType: 'snack',
            quantityG: 50,
            servingQuantity: 50,
            servingUnit: 'g',
            createdAt: '2026-01-01T00:01:00.000Z',
          },
        ])
      );
    });

    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.goto('/');

    const snackSection = page.getByTestId('meal-section-snack');
    const diaryBrand = snackSection.getByText('Atlas Nutrition');
    await expect(diaryBrand).toBeVisible();
    await expect(diaryBrand).toHaveCSS('white-space', 'nowrap');
    await expect(snackSection.getByText('Hidden Generic Brand')).toHaveCount(0);

    await page.getByRole('button', { name: /edit chocolate protein bar diary entry/i }).click();

    await expect(page.getByText('Atlas Nutrition', { exact: true })).toHaveCount(2);
    await expect(page.getByText('Beacon Foods')).toBeVisible();
  });
});
