import { test, expect } from '@playwright/test';

test.describe('Calorie burn manual entry', () => {
  test('logs exercise from a preset and shows net calories', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /Add exercise burn/i }).click();
    await page.getByRole('button', { name: /Use Walking preset/i }).click();
    await page.getByLabel(/Exercise duration minutes input/i).fill('60');

    await expect(page.getByLabel(/Calories burned input/i)).toHaveValue('210');

    await page.getByRole('button', { name: /Add exercise to diary/i }).click();

    await expect(page.getByText('Walking').first()).toBeVisible();
    await expect(page.getByText('210 kcal').first()).toBeVisible();
    await expect(page.getByText('0 intake')).toBeVisible();
    await expect(page.getByText('210 burned')).toBeVisible();
    await expect(page.getByText('-210 net')).toBeVisible();
  });
});
