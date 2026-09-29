import { expect, test } from '@playwright/test';

test('month selector, trend, and nutrition stay on the same calendar month', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-02-15T12:00:00'));
  await page.addInitScript(() => {
    localStorage.setItem(
      'calorie-tracker:foods',
      JSON.stringify([
        {
          id: 'month-food',
          name: 'Month food',
          caloriesPer100g: 400,
          proteinPer100g: 20,
          carbsPer100g: 40,
          fatPer100g: 10,
          source: 'user',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ])
    );
    localStorage.setItem(
      'calorie-tracker:diary-entries',
      JSON.stringify([
        {
          id: 'jan',
          foodId: 'month-food',
          date: '2026-01-31',
          mealType: 'lunch',
          quantityG: 100,
          createdAt: '2026-01-31T12:00:00.000Z',
        },
        {
          id: 'feb-1',
          foodId: 'month-food',
          date: '2026-02-01',
          mealType: 'lunch',
          quantityG: 50,
          createdAt: '2026-02-01T12:00:00.000Z',
        },
        {
          id: 'feb-2',
          foodId: 'month-food',
          date: '2026-02-14',
          mealType: 'lunch',
          quantityG: 100,
          createdAt: '2026-02-14T12:00:00.000Z',
        },
      ])
    );
    localStorage.setItem(
      'calorie-tracker:targets',
      JSON.stringify([{ id: 'month-target', calories: 300, effectiveFrom: '2026-01-01' }])
    );
  });

  await page.goto('/history');
  await page.getByRole('button', { name: 'Month', exact: true }).click();
  const label = page.getByTestId('history-selected-month-label');
  const nutrition = page.getByTestId('month-nutrition-card');
  await expect(label).toHaveAttribute('aria-label', 'Selected month: February 2026');
  await expect(nutrition.getByText('Monthly nutrition')).toBeVisible();
  await expect(nutrition.getByText('Monthly intake total: 600 kcal')).toBeVisible();
  await expect(nutrition.getByText('300', { exact: true })).toBeVisible();
  await expect(nutrition.getByText('On target')).toBeVisible();
  await expect(page.locator('[data-testid^="history-trend-dot-"]')).toHaveCount(6);
  await expect(page.getByTestId('history-trend-dot-2026-02-01')).toHaveAccessibleName(
    'February 2026 · 300 kcal'
  );

  await page.getByRole('button', { name: 'Previous monthly nutrition summary' }).click();
  await expect(label).toHaveAttribute('aria-label', 'Selected month: January 2026');
  await expect(nutrition.getByText('Monthly intake total: 400 kcal')).toBeVisible();
  await expect(page.getByTestId('history-trend-dot-2026-01-01')).toHaveAccessibleName(
    'January 2026 · 400 kcal'
  );
  await page.getByRole('button', { name: 'Next monthly nutrition summary' }).click();
  await expect(label).toHaveAttribute('aria-label', 'Selected month: February 2026');

  await page.getByRole('button', { name: 'Week', exact: true }).click();
  await expect(page.getByTestId('history-selected-week-label')).toHaveAttribute(
    'aria-label',
    /Selected week:/
  );
  await expect(
    page.getByTestId('weekly-nutrition-card').getByText('Weekly nutrition')
  ).toBeVisible();
  await expect(page.locator('[data-testid^="history-trend-dot-"]')).toHaveCount(7);
});
