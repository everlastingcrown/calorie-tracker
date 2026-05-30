import { test, expect } from '@playwright/test';

test.describe('Error recovery', () => {
  test('shows a friendly screen and restarts after an unhandled render error', async ({ page }) => {
    await page.goto('/__e2e-render-crash');

    await expect(page.getByText('Something went wrong')).toBeVisible();
    await page.getByRole('button', { name: 'Restart app' }).click();

    await expect(page.getByRole('tab', { name: /Diary/i }).first()).toBeVisible();
  });
});
