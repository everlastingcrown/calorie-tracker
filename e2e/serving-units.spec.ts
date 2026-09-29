import { test, expect } from '@playwright/test';

test.describe('Serving units', () => {
  test('explains by-weight and high, medium, and low serving quality', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.goto('/');
    await expect(page.getByTestId('diary-screen')).toHaveCSS('background-color', 'rgb(17, 24, 39)');

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();
    await page.getByPlaceholder(/chicken breast/i).fill('Apple');
    await page.getByRole('textbox', { name: /calories/i }).fill('52');
    await page.getByRole('button', { name: /serving unit cup/i }).click();
    await page.getByRole('textbox', { name: /quantity/i }).fill('1');
    await page.getByText('Add to diary').click();

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /select apple/i }).click();

    await expect(
      page.getByRole('button', { name: /library food unit g, by weight/i })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /library food unit cup, high/i })).toBeVisible();
    await expect(
      page.getByRole('button', { name: /library food unit medium, medium/i })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /library food unit tbsp, low/i })).toBeVisible();

    let dialogMessage = '';
    page.once('dialog', async (dialog) => {
      dialogMessage = dialog.message();
      await dialog.accept();
    });
    await page
      .getByRole('button', { name: /library food unit medium, medium/i })
      .getByRole('button', { name: 'Medium serving quality help' })
      .click();
    expect(dialogMessage).toContain('By weight:');
    expect(dialogMessage).toContain('High:');
    expect(dialogMessage).toContain('Medium:');
    expect(dialogMessage).toContain('Low:');
    await expect(page.getByText('Quantity (cup)')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('1');
  });

  test('logs a diary entry with a selected serving unit', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();
    await page.getByPlaceholder(/chicken breast/i).fill('Serving Unit Oats');
    await page.getByRole('textbox', { name: /calories/i }).fill('150');
    await page.getByRole('button', { name: /serving unit cup/i }).click();
    await page.getByRole('textbox', { name: /quantity/i }).fill('1');
    await page.getByText('Add to diary').click();

    await expect(page.getByText('Serving Unit Oats').first()).toBeVisible();
    await expect(page.getByText(/^1 cup ·/)).toBeVisible();

    await page.getByRole('button', { name: 'Edit Serving Unit Oats diary entry' }).click();
    await page.getByRole('textbox', { name: /edit food quantity/i }).fill('1.5');
    await page.getByRole('button', { name: 'Save diary entry changes' }).click();
    await expect(page.getByText(/^1.5 cups ·/)).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('225');
  });

  test('calculates calories from the selected unit instead of the stored serving type', async ({
    page,
  }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();
    await page.getByPlaceholder(/chicken breast/i).fill('Serving Unit Milk');
    await page.getByRole('textbox', { name: /calories/i }).fill('240');
    await page.getByRole('button', { name: /serving unit cup/i }).click();
    await page.getByRole('textbox', { name: /quantity/i }).fill('1');
    await page.getByText('Add to diary').click();

    await expect(page.getByText('Serving Unit Milk').first()).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('240');

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /select serving unit milk/i }).click();
    await page.getByRole('button', { name: /library food unit tbsp/i }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('textbox', { name: /library food quantity/i }).fill('2');
    await expect(
      page.getByTestId('library-food-serving-nutrition').getByText('30 kcal', { exact: true })
    ).toBeVisible();
    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('270');
    await expect(page.getByText(/^2 tablespoons ·/)).toBeVisible();

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /select serving unit milk/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('2');
    await expect(
      page.getByTestId('library-food-serving-nutrition').getByText('30 kcal', { exact: true })
    ).toBeVisible();
  });

  test('logs a branded food by serving count or grams', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'branded-protein-bar',
            name: 'Paperclip Protein Bar',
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
    });

    await page.goto('/');

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('protein bar');
    await page.getByRole('button', { name: /select paperclip protein bar/i }).click();

    await expect(
      page.getByRole('button', { name: /library food unit 1 bar \(45 g\)/i })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /library food unit g/i })).toBeVisible();

    await page.getByRole('textbox', { name: /library food quantity/i }).fill('2');
    await expect(
      page.getByTestId('library-food-serving-nutrition').getByText('360 kcal', { exact: true })
    ).toBeVisible();

    await page.getByRole('button', { name: /library food unit g/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('90');
    await expect(
      page.getByTestId('library-food-serving-nutrition').getByText('360 kcal', { exact: true })
    ).toBeVisible();

    await page.getByRole('button', { name: /library food unit 1 bar \(45 g\)/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('2');
    await expect(
      page.getByTestId('library-food-serving-nutrition').getByText('360 kcal', { exact: true })
    ).toBeVisible();
  });
});
