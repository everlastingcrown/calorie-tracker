import { test, expect } from '@playwright/test';

test.describe('Diary empty state', () => {
  test('keeps empty diary days quiet while preserving add controls', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByText('No entries — tap + to add your first meal')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /add your first meal/i })).toHaveCount(0);
    await expect(page.getByText('No entries yet').first()).toBeVisible();
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await expect(page.getByText('Food Library')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /search food databases/i })).toBeVisible();
  });
});
