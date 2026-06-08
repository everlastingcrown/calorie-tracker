import { test, expect } from '@playwright/test';

test.describe('History trend chart', () => {
  test('renders measured connector lines between logged days', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /^quick add calories$/i }).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('600');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByText('‹').click();
    await expect(page.getByText('Yesterday')).toBeVisible();
    await page.getByRole('button', { name: /^quick add calories$/i }).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('300');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();

    await expect(page.getByTestId('history-trend-chart')).toBeVisible();
    await expect(page.getByTestId('history-trend-segment').first()).toBeVisible();

    const diagonalSegment = page.getByTestId('history-trend-segment').nth(5);
    await expect(diagonalSegment).toBeVisible();
    const box = await diagonalSegment.boundingBox();

    expect(box?.width).toBeGreaterThan(50);
    expect(box?.height).toBeGreaterThan(20);
  });
});
