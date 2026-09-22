import { test, expect } from '@playwright/test';
import { openQuickAddFromRadial } from './helpers/diaryActions';

test.describe('Web persistence', () => {
  test('keeps target and diary data after a page reload', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('1000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByLabel('Calories, protein, carbs, and fat updated')).toBeVisible();

    await page.goto('/');
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('250');
    await page.getByRole('textbox', { name: /label input/i }).fill('reload snack');
    await page.getByRole('button', { name: /add to diary/i }).click();
    await expect(page.getByText('reload snack')).toBeVisible();

    const calorieSummaryToggle = page.getByTestId('diary-calorie-summary-toggle');
    const tapTarget = await calorieSummaryToggle.boundingBox();
    expect(tapTarget?.width).toBeGreaterThanOrEqual(44);
    expect(tapTarget?.height).toBeGreaterThanOrEqual(44);
    await expect(page.getByTestId('diary-calorie-summary-toggle-indicator')).toBeVisible();
    await calorieSummaryToggle.click();
    await expect(page.getByTestId('diary-calorie-summary-mode-label')).toHaveText('Remaining');
    await expect(calorieSummaryToggle).toHaveAttribute(
      'aria-label',
      'Daily calories remaining: 750 kcal'
    );
    await expect(page.getByTestId('diary-target-energy')).toHaveText('750 kcal');

    await page.reload();

    await expect(page.getByText('reload snack')).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('250');
    await expect(page.getByTestId('diary-calorie-summary-mode-label')).toHaveText('Remaining');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('750 kcal');
    await page.getByTestId('diary-calorie-summary-toggle').click();
    await expect(page.getByTestId('diary-calorie-summary-mode-label')).toHaveText('Target');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('1000 kcal');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await expect(page.getByRole('textbox', { name: /daily calorie target input/i })).toHaveValue(
      '1000'
    );
  });
});
