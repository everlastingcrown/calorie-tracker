import { test, expect } from '@playwright/test';

for (const theme of ['light', 'dark'] as const) {
  test(`appends diary entries and keeps edits in place with a long list in ${theme} theme`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.addInitScript(() => {
      if (window.localStorage.getItem('calorie-tracker:diary-entries')) return;
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const foods = Array.from({ length: 21 }, (_, index) => ({
        id: `order-food-${index}`,
        name: `Order food ${index}`,
        caloriesPer100g: 100,
        servingSizeG: 100,
        barcode: null,
        source: 'user',
        createdAt: `2026-01-01T00:${String(index).padStart(2, '0')}:00.000Z`,
      }));
      window.localStorage.setItem('calorie-tracker:foods', JSON.stringify(foods));
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify(
          foods.map((food, index) => ({
            id: `order-entry-${index}`,
            foodId: food.id,
            date,
            mealType: index === 20 ? 'dinner' : 'snack',
            quantityG: 100,
            createdAt: food.createdAt,
          }))
        )
      );
    });
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: new RegExp(`^Use ${theme} theme$`, 'i') }).click();
    await page.goto('/');

    const snack = page.getByTestId('meal-section-snack');
    const rows = snack.getByRole('button', { name: /^edit .* diary entry$/i });
    const originalOrder = Array.from(
      { length: 20 },
      (_, index) => `Edit Order food ${index} diary entry`
    );
    const labels = () =>
      rows.evaluateAll((elements) => elements.map((el) => el.getAttribute('aria-label')));
    await expect.poll(labels).toEqual(originalOrder);

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();
    await page.getByRole('textbox', { name: /food name/i }).fill('Newest order food');
    await page.getByRole('textbox', { name: /calories/i }).fill('150');
    await page.getByRole('textbox', { name: /^quantity$/i }).fill('100');
    await page.getByRole('button', { name: 'Snacks', exact: true }).click();
    await page.getByText('Add to diary', { exact: true }).click();

    const appendedOrder = [...originalOrder, 'Edit Newest order food diary entry'];
    await expect.poll(labels).toEqual(appendedOrder);
    const lastRow = rows.last();
    await lastRow.scrollIntoViewIfNeeded();
    await expect(lastRow).toBeInViewport();
    await expect(lastRow).toHaveAccessibleName(appendedOrder.at(-1)!);
    await expect(
      page
        .getByTestId('meal-section-dinner')
        .getByRole('button', { name: 'Edit Order food 20 diary entry' })
    ).toHaveCount(1);

    await rows.nth(4).click();
    await page.getByRole('textbox', { name: /edit food quantity/i }).fill('250');
    await page.getByRole('button', { name: /save diary entry changes/i }).click();
    await expect.poll(labels).toEqual(appendedOrder);
    await expect(rows.nth(4).getByText('250 kcal', { exact: true })).toBeVisible();

    await page.reload();
    await expect.poll(labels).toEqual(appendedOrder);
  });
}
