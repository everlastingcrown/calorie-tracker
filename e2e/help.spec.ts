import { expect, test } from '@playwright/test';

test.describe('In-app help', () => {
  test('opens from Settings and explains core workflows', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: /open help and guides/i }).click();

    const helpScreen = page.getByTestId('help-screen');
    await expect(helpScreen).toBeVisible();
    await expect(helpScreen.getByText('How Calorie Tracker works')).toBeVisible();
    await expect(helpScreen.getByText('Log food and drinks')).toBeVisible();
    await expect(helpScreen.getByText('Track exercise')).toBeVisible();
    await expect(helpScreen.getByText('Review progress')).toBeVisible();
    await expect(helpScreen.getByText('Manage and protect your data')).toBeVisible();

    await page.getByRole('button', { name: /back to settings/i }).click();
    await expect(page.getByTestId('settings-screen')).toBeVisible();
  });
});
