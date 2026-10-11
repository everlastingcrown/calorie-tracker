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
  await page.getByRole('button', { name: /Open diary entry.*breakfast/ }).click();
  await expect(
    page.getByRole('textbox', { name: 'Edit food quantity', exact: true })
  ).toBeVisible();
  await page.getByText('Cancel', { exact: true }).click();
  await page.getByRole('button', { name: /add food to diary/i }).click();
  await page.getByRole('button', { name: 'Manage custom foods' }).click();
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

for (const theme of ['light', 'dark']) {
  test(`creates the first custom food and returns to the manager in ${theme} theme`, async ({
    page,
  }) => {
    if (theme === 'dark') {
      await page.goto('/settings/display');
      await page.getByRole('button', { name: /use dark theme/i }).click();
    }
    await page.goto('/');
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: 'Manage custom foods' }).click();
    await page.getByRole('button', { name: 'Create custom food', exact: true }).click();
    await page.getByRole('textbox', { name: 'Food name', exact: true }).fill('First custom bowl');
    await page.getByRole('textbox', { name: 'Calories', exact: true }).fill('200');
    await page.getByRole('button', { name: 'Add to diary', exact: true }).click();
    await expect(
      page.getByRole('button', { name: 'Edit custom food First custom bowl' })
    ).toBeVisible();
    await expect(page.getByText('No custom foods yet.', { exact: true })).toHaveCount(0);
  });
}

test('expands references and opens a blocking saved meal', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'calorie-tracker:foods',
      JSON.stringify([
        {
          id: 'used',
          name: 'Custom bowl',
          caloriesPer100g: 200,
          proteinPer100g: 0,
          carbsPer100g: 0,
          fatPer100g: 0,
          servingSizeG: 100,
          servingQuantity: 100,
          servingUnit: 'g',
          barcode: null,
          source: 'user',
          createdAt: '2026-10-01T00:00:00Z',
        },
      ])
    );
    localStorage.setItem(
      'calorie-tracker:diary-entries',
      JSON.stringify(
        Array.from({ length: 6 }, (_, i) => ({
          id: `entry-${i}`,
          foodId: 'used',
          date: `2026-10-0${i + 1}`,
          mealType: 'lunch',
          quantityG: 100,
          createdAt: '2026-10-01T00:00:00Z',
        }))
      )
    );
    localStorage.setItem(
      'calorie-tracker:meal-combos',
      JSON.stringify([
        {
          id: 'meal',
          name: 'Blocking lunch',
          createdAt: '2026-10-01T00:00:00Z',
          updatedAt: '2026-10-01T00:00:00Z',
        },
      ])
    );
    localStorage.setItem(
      'calorie-tracker:meal-combo-items',
      JSON.stringify([
        {
          id: 'item',
          comboId: 'meal',
          foodId: 'used',
          quantityG: 100,
          sortOrder: 0,
        },
      ])
    );
  });
  await page.goto('/');
  await page.getByRole('button', { name: /add food to diary/i }).click();
  await page.getByRole('button', { name: 'Manage custom foods' }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete custom food Custom bowl' }).click();
  await expect(page.getByText('7 blocking references')).toBeVisible();
  await expect(page.getByRole('button', { name: /Open diary entry/ })).toHaveCount(5);
  await page.getByRole('button', { name: 'Open diary entry 2026-10-06 · lunch' }).click();
  await expect(page.getByRole('textbox', { name: 'Edit food quantity', exact: true })).toHaveValue(
    '100'
  );
  await page.getByText('Cancel', { exact: true }).click();
  await expect(
    page.getByTestId('meal-section-lunch').getByText('Custom bowl', { exact: true })
  ).toBeVisible();
  await page.getByRole('button', { name: /add food to diary/i }).click();
  await page.getByRole('button', { name: 'Manage custom foods' }).click();
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete custom food Custom bowl' }).click();
  await page.getByRole('button', { name: 'Show more blocking references' }).click();
  await page.getByRole('button', { name: 'Open saved meal Blocking lunch' }).click();
  await expect(page.getByRole('textbox', { name: /name/i })).toHaveValue('Blocking lunch');
});
