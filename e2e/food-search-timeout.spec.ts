import { test, expect } from '@playwright/test';

test.describe('Food search timeout', () => {
  test('shows a retry state when food database requests stall', async ({ page }) => {
    await page.clock.install();

    await page.route('**/fdc/v1/foods/search**', () => {});
    await page.route('**/cgi/search.pl**', () => {});

    await page.goto('/');
    await page.getByRole('button', { name: /add your first meal/i }).click();
    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('beans');
    await page.getByRole('button', { name: /show food search options/i }).click();
    await expect(page.getByText('Local results appear first.')).toBeVisible();
    await page.getByRole('button', { name: /search online food databases/i }).click();

    await expect(page.getByText('Searching food databases…')).toBeVisible();
    await page.clock.fastForward(10000);
    await expect(page.getByText('Food search needs a retry')).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /retry food database search/i })).toBeVisible();
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });
});
