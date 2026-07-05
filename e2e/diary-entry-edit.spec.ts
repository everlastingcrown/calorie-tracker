import { test, expect } from '@playwright/test';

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
});
