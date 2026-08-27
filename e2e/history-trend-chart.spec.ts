import { test, expect } from '@playwright/test';
import { openQuickAddFromRadial } from './helpers/diaryActions';

test.describe('History trend chart', () => {
  test('renders measured connector lines between logged days', async ({ page }) => {
    await page.goto('/');

    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('600');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByText('‹').click();
    await expect(page.getByText('Yesterday')).toBeVisible();
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('300');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();

    await expect(page.getByTestId('history-trend-chart')).toBeVisible();
    await expect(page.getByText('Your calories')).toBeVisible();
    await expect(page.getByText('Calorie target')).toBeVisible();
    await expect(page.getByTestId('history-trend-segment').first()).toBeVisible();

    const todayDot = page.getByRole('button', { name: /600 kcal/ });
    await todayDot.click();
    await expect(page.getByTestId('history-trend-tooltip')).toContainText('600 kcal');

    const todayWeekday = new Date().getDay();
    const diagonalSegment = page
      .getByTestId('history-trend-segment')
      .nth(Math.max(0, todayWeekday - 1));
    await expect(diagonalSegment).toBeVisible();
    const box = await diagonalSegment.boundingBox();

    expect(box?.width).toBeGreaterThan(50);
    expect(box?.height).toBeGreaterThan(20);
  });
});
