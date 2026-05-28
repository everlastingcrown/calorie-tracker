import { test, expect } from '@playwright/test';

test.describe('Diary entry editing', () => {
  test('updates the diary entry food, meal type, and quantity', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /search/i })
      .first()
      .click();
    await page.getByRole('button', { name: /^add food$/i }).click();
    await page.getByRole('textbox', { name: /food name/i }).fill('Edit Source Oats');
    await page.getByRole('textbox', { name: /calories per 100g/i }).fill('380');
    await page.getByRole('textbox', { name: /serving size/i }).fill('50');
    await page.getByText('Add to Library').click();

    await page.getByRole('button', { name: /^add food$/i }).click();
    await page.getByRole('textbox', { name: /food name/i }).fill('Edit Target Yogurt');
    await page.getByRole('textbox', { name: /calories per 100g/i }).fill('120');
    await page.getByRole('textbox', { name: /serving size/i }).fill('150');
    await page.getByText('Add to Library').click();

    await page.getByRole('tab', { name: /diary/i }).first().click();
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /choose from food library/i }).click();
    await page.getByRole('button', { name: /select edit source oats/i }).click();
    await page.getByRole('button', { name: /add selected food to diary/i }).click();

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
});
