import { expect, test } from '@playwright/test';

test.describe('Diary tutorial', () => {
  test('shows once, explains the diary, persists dismissal, and replays from Help', async ({
    page,
  }) => {
    await page.goto('/');
    await page.evaluate(() => {
      window.localStorage.setItem('calorie-tracker:onboarding-completed', '1');
      window.localStorage.setItem('calorie-tracker:health-disclaimer-accepted-version', '1');
      window.localStorage.setItem('calorie-tracker:add-food-hold-tooltip-dismissed', '1');
      window.localStorage.removeItem('calorie-tracker:diary-tutorial-completed');
    });
    await page.reload();

    const overlay = page.getByTestId('diary-tutorial-overlay');
    await expect(overlay).toBeVisible();
    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: 'Next diary tutorial step' }).click();
    await expect(page.getByText('Your daily summary', { exact: true })).toBeVisible();
    await expect(page.getByText(/Tap the date to choose another day/)).toBeVisible();
    await expect(page.getByText(/Tap Target or Remaining/)).toBeVisible();
    await expect(page.getByText(/weekly average and macro views/)).toBeVisible();

    await page.getByRole('button', { name: 'Next diary tutorial step' }).click();
    await expect(page.getByText('More ways to add', { exact: true })).toBeVisible();
    await expect(overlay.getByText(/Quick add calories/)).toBeVisible();
    await expect(overlay.getByText(/Quick add meal/)).toBeVisible();
    await expect(overlay.getByText(/Templates/)).toBeVisible();
    await expect(overlay.getByText(/Exercise —/)).toBeVisible();
    await expect(overlay.getByText(/Scan —/)).toBeVisible();

    await page.getByRole('button', { name: 'Next diary tutorial step' }).click();
    await expect(page.getByText('History and settings', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Done with diary tutorial' }).click();

    await expect(overlay).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => window.localStorage.getItem('calorie-tracker:diary-tutorial-completed'))
      )
      .toBe('1');

    await page.reload();
    await expect(overlay).toHaveCount(0);

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Help & guides settings' }).click();
    await page.getByRole('button', { name: 'Replay diary tutorial' }).click();

    await expect(page.getByText('Add a food', { exact: true })).toBeVisible();
    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await page.getByRole('button', { name: 'Close diary tutorial' }).click();
    await expect(overlay).toHaveCount(0);
  });
});
