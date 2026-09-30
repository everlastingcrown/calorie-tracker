import { expect, test } from '@playwright/test';

for (const { name, calories } of [
  { name: 'varying counts', calories: [1800, 1900, 2000, 2100, 2200, 2300, 2400] },
  { name: 'identical counts', calories: Array(7).fill(2000) },
]) {
  test(`weekly bars fill their plot for ${name} on phone and tablet`, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-09-19T12:00:00'));
    await page.addInitScript((counts: number[]) => {
      localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'chart-food',
            name: 'Chart food',
            caloriesPer100g: 100,
            proteinPer100g: 0,
            carbsPer100g: 0,
            fatPer100g: 0,
            source: 'user',
            createdAt: '2026-09-13T00:00:00.000Z',
          },
        ])
      );
      localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify(
          counts.map((count, index) => ({
            id: `chart-${index}`,
            foodId: 'chart-food',
            date: `2026-09-${String(13 + index).padStart(2, '0')}`,
            mealType: 'lunch',
            quantityG: count,
            createdAt: `2026-09-${String(13 + index).padStart(2, '0')}T12:00:00.000Z`,
          }))
        )
      );
      localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([{ id: 'high-target', calories: 10000, effectiveFrom: '2026-09-13' }])
      );
    }, calories);

    for (const width of [320, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/history');
      const plots = page.locator('[data-testid^="weekly-nutrition-plot-"]');
      const bars = page.locator('[data-testid^="weekly-nutrition-bar-"]');
      await expect(plots).toHaveCount(7);
      const plotBoxes = await plots.evaluateAll((elements) =>
        elements.map((element) => element.getBoundingClientRect().toJSON())
      );
      const barBoxes = await bars.evaluateAll((elements) =>
        elements.map((element) => element.getBoundingClientRect().toJSON())
      );
      expect(plotBoxes.every((box) => box.height >= 100)).toBe(true);
      expect(Math.max(...barBoxes.map((box) => box.height))).toBeGreaterThan(90);
      expect(
        barBoxes.every((box, index) => Math.abs(box.bottom - plotBoxes[index].bottom) < 3)
      ).toBe(true);
      if (name === 'varying counts') {
        expect(barBoxes[6].height - barBoxes[0].height).toBeGreaterThan(70);
      } else {
        expect(barBoxes.every((box) => Math.abs(box.height - barBoxes[0].height) < 1)).toBe(true);
      }
      await expect(page.getByText('Average daily calories')).toBeVisible();
      await expect(page.getByText('Daily average')).toBeVisible();
    }

    if (name === 'varying counts') {
      await page
        .getByRole('tab', { name: /settings/i })
        .first()
        .click();
      await page.getByRole('button', { name: 'Open Display & food settings' }).click();
      await page.getByRole('button', { name: /use dark theme/i }).click();
      await page.goto('/history');
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await expect(page.getByTestId('weekly-nutrition-bar-2026-09-19')).toBeVisible();
    }
  });
}
