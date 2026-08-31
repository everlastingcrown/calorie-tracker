import { expect, test } from '@playwright/test';

async function longPress(
  page: import('@playwright/test').Page,
  target: import('@playwright/test').Locator
) {
  await target.hover();
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.up();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const createdAt = '2026-01-01T00:00:00.000Z';
    const today = new Date();
    const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const food = {
      id: 'long-press-hint-food',
      name: 'Hint Cereal',
      caloriesPer100g: 380,
      proteinPer100g: 8,
      carbsPer100g: 72,
      fatPer100g: 6,
      servingSizeG: 40,
      barcode: null,
      source: 'user',
      createdAt,
    };

    window.localStorage.setItem('calorie-tracker:foods', JSON.stringify([food]));
    window.localStorage.setItem(
      'calorie-tracker:diary-entries',
      JSON.stringify([
        {
          id: 'long-press-hint-entry',
          foodId: food.id,
          date: localDate,
          mealType: 'breakfast',
          quantityG: 40,
          createdAt,
        },
      ])
    );
    if (!window.sessionStorage.getItem('food-long-press-hint-test-initialized')) {
      window.localStorage.removeItem('calorie-tracker:food-long-press-hint-dismissed');
      window.sessionStorage.setItem('food-long-press-hint-test-initialized', '1');
    }
  });
});

test('shows once, persists Got it dismissal, and stays dismissed after reload', async ({
  page,
}) => {
  await page.goto('/');

  const hint = page.getByTestId('food-long-press-hint');
  await expect(hint).toBeVisible();
  await page.getByRole('button', { name: /dismiss food long-press tip/i }).click();
  await expect(hint).toHaveCount(0);

  await page.reload();
  await expect(hint).toHaveCount(0);
});

test('automatically dismisses and persists after the first long-press', async ({ page }) => {
  await page.goto('/');

  const hint = page.getByTestId('food-long-press-hint');
  await expect(hint).toBeVisible();
  await longPress(page, page.getByRole('button', { name: /edit hint cereal diary entry/i }));
  await expect(hint).toHaveCount(0);
  await expect(
    page.evaluate(() =>
      window.localStorage.getItem('calorie-tracker:food-long-press-hint-dismissed')
    )
  ).resolves.toBe('1');

  await page.reload();
  await expect(hint).toHaveCount(0);
});
