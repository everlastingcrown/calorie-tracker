import { test, expect } from '@playwright/test';

test.describe('Diary information density', () => {
  test('keeps secondary diary details collapsed until requested', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByText('Today').first()).toBeVisible();
    await expect(page.getByText('net').first()).toBeVisible();
    await expect(page.getByText('Exercise').first()).toBeVisible();
    await expect(page.getByText('Breakfast').first()).toBeVisible();
    await expect(page.getByText('Lunch').first()).toBeVisible();
    await expect(page.getByText('Dinner').first()).toBeVisible();

    await expect(page.getByText('Weekly average')).toHaveCount(0);
    await expect(page.getByText('Macros')).toHaveCount(0);
    await expect(page.getByText('Saved Meals')).toHaveCount(0);
    await expect(page.getByText(/^Details$/)).toHaveCount(0);

    await expect(page.getByTestId('diary-details-drag-bar')).toBeVisible();
    await page.getByRole('button', { name: /show diary details/i }).click();

    await expect(page.getByText('Weekly average')).toBeVisible();
    await expect(page.getByText('Macros')).toBeVisible();
    await expect(page.getByText('Saved Meals')).toBeVisible();
  });
});
