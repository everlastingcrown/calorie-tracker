import { test, expect } from '@playwright/test';
import { openQuickAddFromRadial } from './helpers/diaryActions';

test.describe('History trend chart', () => {
  test('renders measured connector lines between logged days', async ({ page }) => {
    await page.addInitScript(() => {
      const formatDate = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);

      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'history-old-target',
            calories: 500,
            proteinG: null,
            carbsG: null,
            fatG: null,
            effectiveFrom: formatDate(yesterday),
          },
          {
            id: 'history-current-target',
            calories: 700,
            proteinG: null,
            carbsG: null,
            fatG: null,
            effectiveFrom: formatDate(today),
          },
        ])
      );
    });

    await page.goto('/');

    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('600');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByText('‹').click();
    await expect(page.getByText('Yesterday')).toBeVisible();
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('300');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.goto('/history');

    await expect(page.getByTestId('history-trend-chart')).toBeVisible();
    await expect(page.getByText('Your calories')).toBeVisible();
    await expect(page.getByText('Calorie target')).toBeVisible();
    await expect(page.getByTestId('history-trend-segment').first()).toBeVisible();
    await expect(page.getByTestId('history-trend-target-segment').first()).toBeVisible();

    const emptyDayDot = page.getByRole('button', { name: /No entries/ }).first();
    await emptyDayDot.click();
    await expect(page.getByTestId('history-trend-tooltip')).toContainText('No entries');
    await expect(page.getByTestId('history-trend-tooltip')).not.toContainText('Your calories 0');

    const todayDot = page.getByRole('button', {
      name: /Your calories 600 kcal · Calorie target 700 kcal/,
    });
    await todayDot.click();
    await expect(page.getByTestId('history-trend-tooltip')).toContainText('600 kcal');
    await expect(page.getByTestId('history-trend-tooltip')).toContainText('700 kcal');

    const todayWeekday = new Date().getDay();
    const diagonalSegment = page
      .getByTestId('history-trend-segment')
      .nth(Math.max(0, todayWeekday - 1));
    await expect(diagonalSegment).toBeVisible();
    const box = await diagonalSegment.boundingBox();

    expect(box?.width).toBeGreaterThan(50);
    expect(box?.height).toBeGreaterThan(20);
  });
  test('uses the selected energy unit for trend labels and tooltips', async ({ page }) => {
    await page.goto('/');
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('600');
    await page.getByRole('button', { name: /add to diary/i }).click();
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use kJ units/i }).click();
    await page.goto('/history');
    const todayDot = page.getByRole('button', { name: /2510 kJ/ });
    await todayDot.click();
    await expect(page.getByTestId('history-trend-tooltip')).toContainText('2510 kJ');
    await expect(page.getByText('2510', { exact: true }).first()).toBeVisible();
  });
});
