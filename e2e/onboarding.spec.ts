import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('First-run onboarding', () => {
  test('requires setup before the app, sets an initial target, and does not repeat', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByLabel('First run onboarding')).toBeVisible();
    await expect(page.getByText('Calorie Tracker')).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
    await expect(page).toHaveURL(/\/setup$/);
    await expect(page.getByText(/Choose your daily target/)).toBeVisible();
    await expect(page.getByText(/Add branded foods when you need them/)).toBeVisible();

    await page
      .getByRole('textbox', { name: /onboarding daily calorie target input/i })
      .fill('1800');
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await expect(page.getByText('0% of 1800 kcal')).toBeVisible();

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await expect(page.getByRole('button', { name: /select banana, cavendish/i })).toHaveCount(0);
    await page.getByRole('textbox', { name: /search food databases/i }).fill('banana cavendish');
    await expect(
      page.getByRole('button', { name: /select banana, cavendish, peeled, raw/i })
    ).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await expect(page.getByText('0% of 1800 kcal')).toBeVisible();
  });

  test('stays on setup until a valid target is entered', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('textbox', { name: /onboarding daily calorie target input/i }).fill('0');
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await expect(page.getByLabel('First run onboarding')).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
  });
});
