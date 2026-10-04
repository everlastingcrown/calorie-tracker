import { test, expect } from '@playwright/test';

test('manages custom foods per serving and preserves referenced foods in dark theme', async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(() => {
    const base = {
      caloriesPer100g: 200,
      proteinPer100g: 10,
      carbsPer100g: 30,
      fatPer100g: 5,
      servingSizeG: 50,
      servingQuantity: 50,
      servingUnit: 'g',
      barcode: null,
      source: 'user',
      createdAt: '2026-10-04T00:00:00.000Z',
    };
    localStorage.setItem(
      'calorie-tracker:foods',
      JSON.stringify([
        { ...base, id: 'used', name: 'Custom Oats' },
        { ...base, id: 'unused', name: 'Accidental Food' },
        { ...base, id: 'database', name: 'Database Food', source: 'usda' },
      ])
    );
    const date = new Date();
    const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    localStorage.setItem(
      'calorie-tracker:diary-entries',
      JSON.stringify([
        {
          id: 'entry',
          foodId: 'used',
          date: today,
          mealType: 'breakfast',
          quantityG: 50,
          createdAt: date.toISOString(),
        },
      ])
    );
  });
  await page.goto('/settings/display');
  await page.getByRole('button', { name: /dark/i }).click();
  await page.goto('/');
  await page.getByRole('button', { name: /add food to diary/i }).click();
  await page.getByRole('button', { name: 'Manage custom foods' }).click();
  await expect(page.getByText('Custom foods', { exact: true })).toBeVisible();
  await expect(page.getByText('Database Food', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Edit custom food Custom Oats' }).click();
  await expect(
    page.getByRole('textbox', { name: 'Energy per serving (kcal)', exact: true })
  ).toHaveValue('100');
  await expect(
    page.getByRole('textbox', { name: 'Protein per serving (g)', exact: true })
  ).toHaveValue('5');
  await page.getByRole('textbox', { name: 'Custom food name', exact: true }).fill('Corrected Oats');
  await page.getByRole('textbox', { name: 'Energy per serving (kcal)', exact: true }).fill('225');
  await page.getByRole('textbox', { name: 'Serving weight (g)', exact: true }).fill('75');
  await page.getByRole('button', { name: 'Save custom food changes' }).click();
  await expect(page.getByRole('button', { name: 'Edit custom food Corrected Oats' })).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete custom food Corrected Oats' }).click();
  await expect(page.getByText(/Could not delete this food/)).toBeVisible();
  page.once('dialog', (dialog) => dialog.dismiss());
  await page.getByRole('button', { name: 'Delete custom food Accidental Food' }).click();
  await expect(
    page.getByRole('button', { name: 'Edit custom food Accidental Food' })
  ).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete custom food Accidental Food' }).click();
  await expect(page.getByRole('button', { name: 'Edit custom food Accidental Food' })).toHaveCount(
    0
  );
  await page.getByRole('button', { name: 'Back to food library' }).click();
  await expect(page.getByRole('button', { name: 'Manage custom foods' })).toBeVisible();
  await page.getByRole('button', { name: 'Close food library' }).click();
  await expect(
    page.getByTestId('meal-section-breakfast').getByText('Corrected Oats')
  ).toBeVisible();
  await expect(
    page
      .getByRole('button', { name: 'Edit Corrected Oats diary entry', exact: true })
      .getByText('150 kcal', { exact: true })
  ).toBeVisible();
  const stored = await page.evaluate(() => ({
    foods: JSON.parse(localStorage.getItem('calorie-tracker:foods')!),
    entries: JSON.parse(localStorage.getItem('calorie-tracker:diary-entries')!),
  }));
  expect(stored.foods.find((food: { id: string }) => food.id === 'used')).toMatchObject({
    name: 'Corrected Oats',
    caloriesPer100g: 300,
    servingSizeG: 75,
  });
  expect(stored.entries[0]).toMatchObject({ foodId: 'used', quantityG: 50 });
  await expect
    .poll(() =>
      page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
      )
    )
    .toBe(true);
});
