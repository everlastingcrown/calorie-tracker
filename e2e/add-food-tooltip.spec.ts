import { expect, test } from '@playwright/test';

test('teaches the add-food hold gesture once and persists dismissal', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    window.localStorage.removeItem('calorie-tracker:add-food-hold-tooltip-dismissed');
  });
  await page.reload();

  const addFoodButton = page.getByRole('button', { name: /add food to diary/i });
  await expect(page.getByTestId('add-food-hold-affordance')).toBeVisible();

  await addFoodButton.click();

  const tooltip = page.getByRole('button', {
    name: /tip: press and hold add food for quick actions\. tap to dismiss\./i,
  });
  await expect(tooltip).toBeVisible();
  await expect(page.getByText('Food Library')).toHaveCount(0);

  await tooltip.click();
  await expect(tooltip).toHaveCount(0);
  await expect(
    page.evaluate(() =>
      window.localStorage.getItem('calorie-tracker:add-food-hold-tooltip-dismissed')
    )
  ).resolves.toBe('1');

  await page.reload();
  await addFoodButton.click();
  await expect(page.getByText('Food Library')).toBeVisible();
  await expect(tooltip).toHaveCount(0);
});
