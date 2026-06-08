import { test, expect } from '@playwright/test';

test.describe('Meal templates', () => {
  test('saves a diary meal as a template and logs it to another meal slot', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /skip onboarding/i }).click();

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();
    await page.getByPlaceholder(/chicken breast/i).fill('Template Oats');
    await page.getByPlaceholder(/e.g. 350/i).fill('300');
    await page.getByPlaceholder('100').last().fill('100');
    await page.getByText('Add to diary').last().click();

    await expect(page.getByText('Template Oats').first()).toBeVisible();
    await page.getByRole('button', { name: /save breakfast as template/i }).click();
    await page.getByRole('textbox', { name: /meal name input/i }).fill('Regular Breakfast');
    await page.getByText('Save Meal').click();
    await expect(page.getByText('Regular Breakfast').first()).toBeVisible();
    await page.getByText('Close').click();

    await page.getByRole('button', { name: /previous day/i }).click();
    await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /breakfast templates/i }).click();
    await expect(page.getByText('Breakfast Templates')).toBeVisible();
    await page.getByRole('button', { name: /log regular breakfast to breakfast/i }).click();

    await expect(page.getByText('Template Oats').first()).toBeVisible();
    await expect(page.getByText(/100g/).first()).toBeVisible();
    await expect(page.getByText('300 kcal').first()).toBeVisible();
  });
});
