import { test, expect } from '@playwright/test';

test.describe('Calorie targets', () => {
  test('tracks remaining calories and target status after setting a daily target', async ({
    page,
  }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('500');
    await page.getByRole('button', { name: /save daily calorie target/i }).click();
    await expect(page.getByText('Current goal: 500 kcal/day')).toBeVisible();

    await page.getByRole('tab', { name: /diary/i }).first().click();
    await expect(page.getByText('0% of 500 kcal')).toBeVisible();
    await expect(page.getByText('500 remaining')).toBeVisible();

    await page.getByRole('button', { name: /quick add calories/i }).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('450');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await expect(page.getByText('Approaching')).toBeVisible();
    await expect(page.getByText('50 remaining')).toBeVisible();
    await expect(page.getByText('90% of 500 kcal')).toBeVisible();
    await expect(page.getByText(/64 kcal\/day/)).toBeVisible();

    await page.getByRole('button', { name: /quick add calories/i }).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('100');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await expect(page.getByText('Over target')).toBeVisible();
    await expect(page.getByText('50 over')).toBeVisible();
    await expect(page.getByText('110% of 500 kcal')).toBeVisible();
  });

  test('includes diary entries across the selected week on web', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('700');
    await page.getByRole('button', { name: /save daily calorie target/i }).click();

    await page.getByRole('tab', { name: /diary/i }).first().click();
    await page.getByRole('button', { name: /quick add calories/i }).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('700');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByText('‹').click();
    await expect(page.getByText('Yesterday')).toBeVisible();
    await page.getByRole('button', { name: /quick add calories/i }).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('700');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByText('Yesterday').click();

    await expect(page.getByText(/200 kcal\/day/)).toBeVisible();
  });
});
