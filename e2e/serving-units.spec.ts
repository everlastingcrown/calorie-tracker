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
    await expect(page.getByText('240 kcal intake')).toBeVisible();

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /select serving unit milk/i }).click();
    await page.getByRole('button', { name: /library food unit tbsp/i }).focus();
    await page.keyboard.press('Enter');
    await page.getByRole('textbox', { name: /library food quantity/i }).fill('2');
    await expect(page.getByText('= 30 kcal')).toBeVisible();
    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    await expect(page.getByText('270 kcal intake')).toBeVisible();
    await expect(page.getByText(/2 tbsp/).first()).toBeVisible();
  });
});
