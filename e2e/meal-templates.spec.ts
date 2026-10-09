import { test, expect } from '@playwright/test';
import { openTemplatesFromRadial } from './helpers/diaryActions';

test.describe('Meal templates', () => {
  test('groups saved meal actions and returns to the manager after editing', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({ theme: 'dark' })
      );
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'saved-meal-toast',
            name: 'Saved Meal Toast',
            caloriesPer100g: 250,
            proteinPer100g: 8,
            carbsPer100g: 45,
            fatPer100g: 3,
            servingSizeG: 40,
            servingQuantity: 1,
            servingUnit: 'slice',
            servingWeightsG: { slice: 40 },
            barcode: null,
            source: 'user',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combos',
        JSON.stringify([
          {
            id: 'saved-breakfast',
            name: 'Saved Breakfast',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combo-items',
        JSON.stringify([
          {
            id: 'saved-breakfast-item',
            comboId: 'saved-breakfast',
            foodId: 'saved-meal-toast',
            quantityG: 40,
            servingQuantity: 1,
            servingUnit: 'slice',
            sortOrder: 0,
          },
        ])
      );
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: 'Use Light theme' }).click();
    await page.getByRole('button', { name: 'Back to settings' }).click();
    await page.getByRole('tab', { name: /diary/i }).first().click();
    await page.getByRole('button', { name: 'Expand Saved Meals' }).click();
    const section = page.getByTestId('quick-add-saved-meals-category');
    const manage = section.getByRole('button', { name: 'Manage saved meals' });
    const create = section.getByRole('button', { name: 'Create saved meal' });
    await expect(manage).toHaveText('Manage');
    const manageBox = await manage.boundingBox();
    const createBox = await create.boundingBox();
    expect(manageBox).not.toBeNull();
    expect(createBox).not.toBeNull();
    expect(manageBox!.y).toBe(createBox!.y);
    expect(createBox!.x - (manageBox!.x + manageBox!.width)).toBeCloseTo(16, 0);
    await manage.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Saved Meals', { exact: true })).toBeVisible();
    await dialog.getByText('Close', { exact: true }).click();

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: 'Use Dark theme' }).click();
    await page.getByRole('button', { name: 'Back to settings' }).click();
    await page.getByRole('tab', { name: /diary/i }).first().click();
    await manage.click();
    await dialog.getByRole('button', { name: 'Edit Saved Breakfast' }).click();
    await dialog.getByRole('textbox', { name: 'Meal name input' }).fill('Discarded Name');
    await dialog.getByText('Cancel', { exact: true }).click();
    await expect(dialog.getByText('Saved Meals', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Saved Breakfast', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Discarded Name')).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Edit Saved Breakfast' }).click();
    await dialog.getByRole('textbox', { name: 'Meal name input' }).fill('Updated Breakfast');
    await dialog.getByRole('button', { name: 'Save meal' }).click();
    await expect(dialog.getByText('Saved Meals', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Updated Breakfast', { exact: true })).toBeVisible();
    await expect(dialog.getByRole('listitem')).toHaveCount(1);
    await expect(dialog.getByRole('listitem')).toHaveAccessibleName('Saved Meal Toast');
    await expect(dialog.getByRole('button', { name: 'Edit Updated Breakfast' })).toBeVisible();

    await dialog.getByText('Close', { exact: true }).click();
    await create.click();
    await expect(dialog.getByText('New Meal', { exact: true })).toBeVisible();
    await dialog.getByText('Cancel', { exact: true }).click();
    await expect(dialog).toHaveCount(0);
  });

  test('creates the first template from an empty meal action menu', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'first-template-food',
            name: 'First Template Toast',
            caloriesPer100g: 250,
            proteinPer100g: 8,
            carbsPer100g: 45,
            fatPer100g: 3,
            servingSizeG: 40,
            servingQuantity: 1,
            servingUnit: 'slice',
            servingWeightsG: { slice: 40 },
            barcode: null,
            source: 'user',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem('calorie-tracker:meal-combos', '[]');
      window.localStorage.setItem('calorie-tracker:meal-combo-items', '[]');
    });

    await page.goto('/');
    const breakfastSection = page.getByTestId('meal-section-breakfast');
    await breakfastSection.getByRole('button', { name: /more actions/i }).click();

    const menu = page.getByTestId('meal-action-menu-breakfast');
    await expect(menu.getByRole('button', { name: /quick add calories/i })).toBeVisible();
    await expect(menu.getByRole('button', { name: /breakfast templates/i })).toBeVisible();
    await menu.getByRole('button', { name: /breakfast templates/i }).click();

    await expect(page.getByText('Breakfast Templates')).toBeVisible();
    await expect(page.getByText(/no saved meals yet/i)).toBeVisible();
    await page.getByText('+ New').click();
    await expect(page.getByText('New Meal')).toBeVisible();
    await page.getByRole('textbox', { name: /meal name input/i }).fill('First Breakfast');
    await page.getByText('+ Add item').click();
    await page.getByRole('textbox', { name: /^search foods$/i }).fill('First Template Toast');
    await page.getByRole('button', { name: /add first template toast/i }).click();
    await page.getByRole('button', { name: /save meal/i }).click();

    await expect(page.getByText('First Breakfast')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /log first breakfast to breakfast/i })
    ).toBeVisible();
  });

  test('reveals a meal picker food source on long press and adds it on tap', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({ theme: 'dark' })
      );
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'picker-long-press-food',
            name: 'Picker Hold Oats',
            caloriesPer100g: 380,
            servingSizeG: 100,
            barcode: null,
            source: 'user',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
    });

    await page.goto('/');
    await openTemplatesFromRadial(page);
    await page.getByText('+ New').click();
    await page.getByRole('textbox', { name: /meal name input/i }).fill('Hold Test');
    await page.getByText('+ Add item').click();
    await page.getByRole('textbox', { name: /^search foods$/i }).fill('Picker Hold Oats');

    const row = page.getByRole('button', { name: /^add picker hold oats$/i });
    await expect(row).toBeVisible();
    const bounds = await row.boundingBox();
    expect(bounds).not.toBeNull();
    await page.mouse.move(bounds!.x + 20, bounds!.y + bounds!.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(450);
    await page.mouse.up();
    await expect(row.getByText('Source: My Foods')).toBeVisible();
    await expect(page.getByText('Add Item')).toBeVisible();

    await row.click();
    await expect(
      page.getByRole('textbox', { name: /meal item quantity for picker hold oats/i })
    ).toBeVisible();
  });

  test('keeps newly searched generic and branded foods visible and loggable', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'afcd-F001123',
            name: 'Biscuit, savoury, from white wheat flour, flaky cracker style',
            caloriesPer100g: 494.02,
            proteinPer100g: 11.5,
            carbsPer100g: 63.6,
            fatPer100g: 20.7,
            servingSizeG: 250,
            servingQuantity: 1,
            servingUnit: 'packet',
            servingDescription: '1 packet',
            servingWeightsG: { packet: 250 },
            servingSizes: [
              {
                grams: 250,
                quantity: 1,
                unit: 'packet',
                description: '1 packet',
                quality: 'high',
              },
              {
                grams: 8.5,
                quantity: 1,
                unit: null,
                description: '1 biscuit/cracker square Arnotts Sao',
                quality: 'medium',
              },
            ],
            barcode: null,
            source: 'afcd',
            createdAt: '2026-08-23T01:22:27.000Z',
          },
          {
            id: 'new-branded-cracker',
            name: 'New Branded Cracker',
            caloriesPer100g: 250,
            proteinPer100g: 5,
            carbsPer100g: 40,
            fatPer100g: 8,
            servingSizeG: 40,
            servingQuantity: 1,
            servingUnit: 'serving',
            servingDescription: '1 pack (40 g)',
            servingWeightsG: { serving: 40 },
            servingSizes: [
              {
                grams: 40,
                quantity: 1,
                unit: 'serving',
                description: '1 pack (40 g)',
                quality: 'high',
              },
            ],
            barcode: '0123456789012',
            source: 'branded_database',
            brandName: 'Paperclip Foods',
            createdAt: '2026-08-23T01:22:27.000Z',
          },
        ])
      );
      window.localStorage.setItem('calorie-tracker:meal-combos', '[]');
      window.localStorage.setItem('calorie-tracker:meal-combo-items', '[]');
    });

    await page.goto('/');
    await openTemplatesFromRadial(page);
    await page.getByText('+ New').click();
    await page.getByRole('textbox', { name: /meal name input/i }).fill('Cracker Pair');

    await page.getByText('+ Add item').click();
    await page.getByRole('textbox', { name: /^search foods$/i }).fill('flaky cracker style');
    await page
      .getByRole('button', {
        name: /add biscuit, savoury, from white wheat flour, flaky cracker style/i,
      })
      .click();
    await page.getByText('+ Add item').click();
    await page.getByRole('textbox', { name: /^search foods$/i }).fill('New Branded Cracker');
    await page.getByRole('button', { name: /add new branded cracker/i }).click();
    await page.getByRole('button', { name: /save meal/i }).click();

    const items = page.getByRole('dialog').getByRole('listitem');
    await expect(items).toHaveCount(2);
    await expect(items.nth(0)).toHaveAccessibleName(
      'Biscuit, savoury, from white wheat flour, flaky cracker style'
    );
    await expect(items.nth(1)).toHaveAccessibleName('New Branded Cracker');
    const firstRow = await items.nth(0).boundingBox();
    const secondRow = await items.nth(1).boundingBox();
    expect(firstRow).not.toBeNull();
    expect(secondRow).not.toBeNull();
    expect(secondRow!.y).toBeGreaterThanOrEqual(firstRow!.y + firstRow!.height);

    await expect(page.getByText('1335 kcal')).toBeVisible();
    await page.getByRole('button', { name: /edit cracker pair/i }).click();
    await expect(
      page.getByRole('textbox', {
        name: /meal item quantity for biscuit, savoury, from white wheat flour, flaky cracker style/i,
      })
    ).toHaveValue('1');
    await expect(
      page.getByRole('textbox', { name: /meal item quantity for new branded cracker/i })
    ).toHaveValue('1');
    await page.getByRole('button', { name: /save meal/i }).click();

    await page.getByRole('button', { name: /^log cracker pair$/i }).click();
    await expect(page.getByText('Total: 1335 kcal')).toBeVisible();
    await expect(page.getByRole('button', { name: /^add to diary$/i })).toBeEnabled();
  });

  test('opens and logs a saved meal from the add radial', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'radial-template-food',
            name: 'Radial Template Toast',
            caloriesPer100g: 250,
            proteinPer100g: 8,
            carbsPer100g: 45,
            fatPer100g: 3,
            servingSizeG: 40,
            servingQuantity: 1,
            servingUnit: 'slice',
            servingWeightsG: { slice: 40 },
            barcode: null,
            source: 'user',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combos',
        JSON.stringify([
          {
            id: 'radial-template',
            name: 'Radial Breakfast',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combo-items',
        JSON.stringify([
          {
            id: 'radial-template-item',
            comboId: 'radial-template',
            foodId: 'radial-template-food',
            quantityG: 40,
            servingQuantity: 1,
            servingUnit: 'slice',
            sortOrder: 0,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          mealTypeTimeBuckets: [{ startTime: '00:00', endTime: '23:59', mealType: 'dinner' }],
        })
      );
    });

    await page.goto('/');
    await openTemplatesFromRadial(page);
    await expect(page.getByRole('dialog').getByText('Saved Meals', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /^log radial breakfast$/i }).click();
    await expect(page.getByRole('button', { name: /^dinner$/i })).toHaveClass(/bg-emerald-500/);
    await page.getByRole('button', { name: /^add to diary$/i }).click();

    await expect(page.getByText('Radial Template Toast').first()).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('100');
  });

  test('uses food library search filters and sorting when adding template items', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const food = (id: string, name: string, caloriesPer100g: number) => ({
        id,
        name,
        caloriesPer100g,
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
          food('template-oats', 'Template Oats', 380),
          food('template-apple', 'Template Apple', 52),
          food('template-chicken', 'Template Chicken', 165),
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combos',
        JSON.stringify([
          {
            id: 'searchable-breakfast',
            name: 'Searchable Breakfast',
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:meal-combo-items',
        JSON.stringify([
          {
            id: 'template-oats-item',
            comboId: 'searchable-breakfast',
            foodId: 'template-oats',
            quantityG: 100,
            servingQuantity: 1,
            servingUnit: 'serving',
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
    await page.getByRole('button', { name: /edit searchable breakfast/i }).click();
    await page.getByText('+ Add item').click();
    await page.getByRole('textbox', { name: /^search foods$/i }).fill('Template');

    const resultButtons = page.getByRole('button', { name: /^add template/i });
    await expect(resultButtons).toHaveCount(3);

    await page.getByRole('button', { name: /show template food search options/i }).click();
    await page.getByRole('button', { name: /filter template foods by meat/i }).click();
    await expect(page.getByRole('button', { name: /add template chicken/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /add template apple/i })).toHaveCount(0);

    await page.getByRole('button', { name: /clear meat/i }).click();
    await page.getByRole('button', { name: /sort template foods by best match/i }).click();
    await page.getByRole('button', { name: /sort template foods by calories/i }).click();
    await expect(resultButtons).toHaveText([/Template Apple/, /Template Chicken/, /Template Oats/]);

    await page.getByRole('button', { name: /add template chicken/i }).click();
    await expect(
      page.getByRole('textbox', { name: /meal item quantity for template chicken/i })
    ).toBeVisible();
  });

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
    await expect(page.getByText(/1.5x 1 bar \(45 g\)/).first()).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('270');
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
            servingSizes: [
              { description: '1 bar (45 g)', grams: 45, quantity: 1, unit: 'bar' },
              { description: '2 bars (90 g)', grams: 90, quantity: 1, unit: 'bar' },
            ],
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
    const quantity = page.getByRole('textbox', {
      name: /saved meal quantity for template protein bar/i,
    });
    await quantity.fill('1.5');
    await page.getByRole('button', { name: /saved meal quantity unit 2 bars/i }).click();
    await expect(quantity).toHaveValue('1.5');
    await expect(page.getByText('Total: 540 kcal')).toBeVisible();
    await page.getByRole('button', { name: /^add to diary$/i }).click();

    await expect(page.getByText('Template Protein Bar').first()).toBeVisible();
    await expect(page.getByText(/1.5x 2 bars \(90 g\)/).first()).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('540');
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
    const itemQuantityInput = page.getByRole('textbox', {
      name: /saved meal quantity for template protein bar/i,
    });
    await itemQuantityInput.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await itemQuantityInput.pressSequentially('0.5');
    await itemQuantityInput.press('Backspace');
    await itemQuantityInput.press('Backspace');
    await expect(itemQuantityInput).toHaveValue('0');
    await expect(page.getByText(/not included · 0 servings/i)).not.toBeVisible();
    await expect(
      page.getByRole('button', { name: /remove template protein bar from saved meal/i })
    ).toBeVisible();
    await itemQuantityInput.pressSequentially('.5');
    await expect(itemQuantityInput).toHaveValue('0.5');
    await itemQuantityInput.press('Backspace');
    await itemQuantityInput.press('Backspace');
    await itemQuantityInput.press('Backspace');
    await expect(itemQuantityInput).toHaveValue('');
    await expect(page.getByText(/not included · 0 servings/i)).not.toBeVisible();
    await itemQuantityInput.pressSequentially('0.5');
    await itemQuantityInput.press('Tab');
    await expect(page.getByRole('button', { name: /^add to diary$/i })).toBeEnabled();
    await expect(page.getByText('Total: 90 kcal')).toBeVisible();

    await itemQuantityInput.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await itemQuantityInput.press('0');
    await expect(page.getByText(/not included · 0 servings/i)).not.toBeVisible();
    await itemQuantityInput.press('Tab');
    await expect(page.getByText(/not included · 0 servings/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /^add to diary$/i })).toBeDisabled();
    await page.getByRole('button', { name: /include template protein bar in saved meal/i }).click();
    await expect(itemQuantityInput).toHaveValue('1');
    await itemQuantityInput.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
    await itemQuantityInput.pressSequentially('0.5');
    await page.getByRole('button', { name: /^add to diary$/i }).click();

    await expect(page.getByText('Template Protein Bar').first()).toBeVisible();
    await expect(page.getByText(/0.5x 1 bar \(45 g\)/).first()).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('90');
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
    const gramQuantityInput = page.getByRole('textbox', {
      name: /saved meal quantity for template oats/i,
    });
    await page.getByRole('button', { name: /remove template oats from saved meal/i }).click();
    await expect(gramQuantityInput).toHaveValue('0');
    await page.getByRole('button', { name: /include template oats in saved meal/i }).click();
    await expect(gramQuantityInput).toHaveValue('240');
    await expect(
      page.getByRole('button', { name: /saved meal quantity unit g,.*selected/i })
    ).toBeVisible();
    await page.getByRole('button', { name: /^add to diary$/i }).click();

    await expect(page.getByText(/240 g/).first()).toBeVisible();
  });

  test('saves a diary meal as a template and logs edited item servings', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          mealTypeTimeBuckets: [{ startTime: '00:00', endTime: '23:59', mealType: 'breakfast' }],
        })
      );
    });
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

  test('selects and saves one source serving when a food has several', async ({ page }) => {
    await page.addInitScript(() => {
      const now = new Date();
      const localDate = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, '0'),
        String(now.getDate()).padStart(2, '0'),
      ].join('-');
      const createdAt = now.toISOString();
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'multi-serving-chocolate',
            name: 'Multi Serving Chocolate',
            caloriesPer100g: 500,
            proteinPer100g: 5,
            carbsPer100g: 60,
            fatPer100g: 30,
            servingSizeG: 50,
            servingQuantity: 1,
            servingUnit: 'serving',
            servingDescription: '1 regular bar',
            servingWeightsG: { serving: 50 },
            servingSizes: [
              {
                grams: 14,
                quantity: 1,
                unit: 'bar',
                description: '1 mini bar',
                quality: 'high',
                confidence: 0.95,
              },
              {
                grams: 50,
                quantity: 1,
                unit: 'bar',
                description: '1 regular bar',
                quality: 'high',
                confidence: 0.95,
              },
            ],
            barcode: null,
            source: 'afcd',
            countryCode: 'AU',
            brandName: null,
            createdAt,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'multi-serving-entry',
            foodId: 'multi-serving-chocolate',
            date: localDate,
            mealType: 'breakfast',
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
      .getByTestId('meal-section-breakfast')
      .getByRole('button', { name: /more actions/i })
      .click();
    await page.getByRole('button', { name: /save breakfast as template/i }).click();

    const miniServing = page.getByRole('button', {
      name: /meal item quantity unit 1 mini bar/i,
    });
    const regularServing = page.getByRole('button', {
      name: /meal item quantity unit 1 regular bar/i,
    });
    await expect(regularServing).toHaveAccessibleName(/1 regular bar, high, selected/i);
    await expect(miniServing).toHaveAccessibleName(/1 mini bar, high$/i);

    await page
      .getByRole('textbox', { name: /meal item quantity for multi serving chocolate/i })
      .fill('2');
    await miniServing.click();
    await expect(miniServing).toHaveAccessibleName(/1 mini bar, high, selected/i);
    await expect(regularServing).toHaveAccessibleName(/1 regular bar, high$/i);
    await expect(
      page.getByRole('textbox', { name: /meal item quantity for multi serving chocolate/i })
    ).toHaveValue('2');
    await page.getByRole('textbox', { name: /meal name input/i }).fill('Mini Chocolate');
    await page.getByRole('button', { name: /save meal/i }).click();

    await expect
      .poll(() =>
        page.evaluate(() => {
          const [item] = JSON.parse(
            window.localStorage.getItem('calorie-tracker:meal-combo-items') ?? '[]'
          );
          return item
            ? {
                quantityG: item.quantityG,
                servingQuantity: item.servingQuantity,
                servingUnit: item.servingUnit,
              }
            : null;
        })
      )
      .toEqual({ quantityG: 28, servingQuantity: 2, servingUnit: 'serving' });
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
