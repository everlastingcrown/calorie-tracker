import { test, expect } from '@playwright/test';

test.describe('Diary library foods', () => {
  test('logs a saved library food to a past selected date', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /search/i })
      .first()
      .click();
    await page.getByRole('button', { name: /^add food$/i }).click();
    await page.getByRole('textbox', { name: /food name/i }).fill('Past Date Oats');
    await page.getByRole('textbox', { name: /calories per 100g/i }).fill('380');
    await page.getByRole('textbox', { name: /serving size/i }).fill('50');
    await page.getByText('Add to Library').click();

    await page.getByRole('tab', { name: /diary/i }).first().click();
    await page.getByText('‹').click();
    await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /choose from food library/i }).click();
    await page.getByRole('button', { name: /select past date oats/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('50');
    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    await expect(page.getByText('Past Date Oats').first()).toBeVisible();
    await expect(page.getByText('190 kcal').first()).toBeVisible();
    await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();
  });
});
