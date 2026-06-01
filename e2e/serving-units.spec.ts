import { test, expect } from '@playwright/test';

test.describe('Serving units', () => {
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
    await expect(page.getByText(/1 cup/).first()).toBeVisible();
  });
});
