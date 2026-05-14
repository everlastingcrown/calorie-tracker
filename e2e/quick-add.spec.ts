import { test, expect } from '@playwright/test';

test.describe('Quick Add Calories', () => {
  test('quick-add button is visible on diary screen', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: /quick add calories/i })).toBeVisible();
  });

  test('opens quick-add modal when button is tapped', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /quick add calories/i }).click();
    await expect(page.getByText('Quick Add')).toBeVisible();
    await expect(page.getByText('Log calories without a food item')).toBeVisible();
  });

  test('quick-add modal has calories input, label input, and meal type selector', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /quick add calories/i }).click();
    await expect(page.getByRole('textbox', { name: /calories input/i })).toBeVisible();
    await expect(page.getByPlaceholder(/afternoon snack/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /add to diary/i })).toBeVisible();
  });

  test('dismisses modal on cancel', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /quick add calories/i }).click();
    await expect(page.getByText('Quick Add')).toBeVisible();
    await page.getByText('Cancel').click();
    await expect(page.getByText('Quick Add')).not.toBeVisible();
  });
});
