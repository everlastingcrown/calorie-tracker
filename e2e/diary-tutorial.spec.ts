import { expect, test } from '@playwright/test';

test.describe('Diary tutorial', () => {
  test('walks forward and backward through interactive diary guidance', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem('calorie-tracker:onboarding-completed', '1');
      window.localStorage.setItem('calorie-tracker:health-disclaimer-accepted-version', '1');
      window.localStorage.setItem('calorie-tracker:add-food-hold-tooltip-dismissed', '1');
      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'tutorial-target',
            calories: 2000,
            proteinG: 120,
            carbsG: 220,
            fatG: 70,
            effectiveFrom: '2000-01-01',
          },
        ])
      );
      window.localStorage.removeItem('calorie-tracker:diary-tutorial-completed');
    });
    await page.reload();

    const overlay = page.getByTestId('diary-tutorial-overlay');
    const next = page.getByRole('button', { name: 'Next diary tutorial step' });
    await expect(overlay).toBeVisible();
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();
    await expect(page.getByText(/press and hold it to reveal quick add/i)).toBeVisible();

    await overlay.click({ position: { x: 2, y: 2 } });
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();

    await next.click();
    await expect(page.getByText('Your calorie target', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-calorie-summary-mode-label')).toHaveText('Target');

    await next.click();
    await expect(page.getByText('See what remains', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-calorie-summary-mode-label')).toHaveText('Remaining');

    await page.getByRole('button', { name: 'Previous diary tutorial step' }).click();
    await expect(page.getByText('Your calorie target', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-calorie-summary-mode-label')).toHaveText('Target');

    await next.click();
    await next.click();
    await expect(page.getByText('Swipe through your week', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-weekly-details')).toBeVisible();

    await next.click();
    await expect(page.getByText('Review your macros', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-macro-details')).toBeVisible();

    const radialSteps = [
      ['Quick add calories', 'add-radial-quick-add'],
      ['Repeat a recent meal', 'add-radial-quick-add-meal'],
      ['Use a saved meal', 'add-radial-templates'],
      ['Log exercise', 'add-radial-exercise'],
      ['Scan a barcode', 'add-radial-scan'],
    ] as const;
    for (const [title, testId] of radialSteps) {
      await next.click();
      await expect(page.getByText(title, { exact: true })).toBeVisible();
      await expect(page.getByTestId(testId)).toBeVisible();
    }

    await next.click();
    await expect(page.getByText('History and settings', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Done with diary tutorial' }).click();
    await expect(overlay).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => window.localStorage.getItem('calorie-tracker:diary-tutorial-completed'))
      )
      .toBe('1');
  });

  test('replays from Help and can be explicitly closed', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem('calorie-tracker:onboarding-completed', '1');
      window.localStorage.setItem('calorie-tracker:health-disclaimer-accepted-version', '1');
      window.localStorage.setItem('calorie-tracker:diary-tutorial-completed', '1');
    });
    await page.reload();
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Help & guides settings' }).click();
    await page.getByRole('button', { name: 'Replay diary tutorial' }).click();
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Close diary tutorial' }).click();
    await expect(page.getByTestId('diary-tutorial-overlay')).toHaveCount(0);
  });
});
