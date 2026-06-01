import { test, expect } from '@playwright/test';

test.describe('Diary empty state', () => {
  test('shows an add-meal CTA when the selected date has no entries', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /skip onboarding/i }).click();

    await expect(page.getByText('No entries — tap + to add your first meal')).toBeVisible();
    await page.getByRole('button', { name: /add your first meal/i }).click();
    await expect(page.getByText('Food Library')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /search food databases/i })).toBeVisible();
  });
});
