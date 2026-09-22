import { test, expect } from '@playwright/test';
import { openQuickAddFromRadial } from './helpers/diaryActions';

test.describe('Calorie targets', () => {
  test('shows a calm visual offset below and above the calorie target', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('1000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByLabel('Calories, protein, carbs, and fat updated')).toBeVisible();
    await expect(page.getByText(/Current goal:/i)).toHaveCount(0);

    await page.goto('/');
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('0');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('1000 kcal');
    await expect(page.getByTestId('diary-calorie-progress-under-target')).toBeVisible();

    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('900');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('900');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('1000 kcal');
    await expect(page.getByText('Approaching')).toHaveCount(0);
    await expect(page.getByTestId('diary-calorie-progress-under-target')).toBeVisible();
    await expect(page.getByTestId('diary-calorie-progress-over-target')).toHaveCount(0);
    await page.getByRole('button', { name: /show weekly diary summary/i }).click();
    await expect(page.getByText(/900 kcal\/day/)).toBeVisible();

    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('200');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByRole('button', { name: /show calories diary summary/i }).click();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('1100');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('1000 kcal');
    await expect(page.getByText('Over target')).toHaveCount(0);
    await expect(page.getByTestId('diary-calorie-progress-under-target')).toHaveCount(0);
    await expect(page.getByTestId('diary-calorie-progress-over-target')).toBeVisible();
  });

  test('calculates and applies a calorie target from body metrics', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('button', { name: /open target calorie calculator/i }).click();
    await expect(page.getByTestId('calorie-calculator-disclaimer')).toBeVisible();
    await page.getByRole('button', { name: /i understand calorie calculator disclaimer/i }).click();
    await expect(page.getByText('Weight (kg)')).toBeVisible();
    await expect(page.getByText('Height (cm)')).toBeVisible();
    await expect(
      page.getByText('This choice is the largest source of maintenance-calorie uncertainty.')
    ).toBeVisible();
    await expect(
      page.getByText('About 45 min brisk walking, cycling, or similar exercise 3–5×/week.')
    ).toBeVisible();
    await page.getByRole('textbox', { name: /calculator current weight input/i }).fill('80');
    await page.getByRole('textbox', { name: /calculator height centimeters input/i }).fill('180');
    await page.getByRole('textbox', { name: /calculator age input/i }).fill('35');
    await page.getByRole('button', { name: /calculator goal lose weight/i }).click();
    await page.getByRole('textbox', { name: /calculator weekly rate input/i }).fill('0.5');
    await page.getByRole('button', { name: /open target calorie calculator/i }).click();
    await page.getByRole('button', { name: /open target calorie calculator/i }).click();
    await expect(
      page.getByRole('textbox', { name: /calculator current weight input/i })
    ).toHaveValue('80');
    await expect(page.getByRole('textbox', { name: /calculator age input/i })).toHaveValue('35');

    await page.reload();
    await page.getByRole('button', { name: /open target calorie calculator/i }).click();
    await expect(
      page.getByRole('textbox', { name: /calculator height centimeters input/i })
    ).toHaveValue('180');
    await expect(page.getByRole('button', { name: /calculator goal lose weight/i })).toHaveCSS(
      'background-color',
      'rgb(16, 185, 129)'
    );
    await page.getByRole('textbox', { name: /calculator age input/i }).fill('36');
    await page.getByRole('button', { name: /calculate target calories/i }).click();

    await expect(page.getByText('Estimated daily target: 1905 kcal/day')).toBeVisible();
    await expect(page.getByText(/Maintenance is a starting estimate/)).toBeVisible();
    await expect(
      page.getByText(/static short-term estimate, not a long-term weight forecast/)
    ).toBeVisible();
    await expect(
      page.getByText(
        /BMR 1584 kcal\/day .* Maintenance 2455 kcal\/day .* Adjustment -550 kcal\/day/
      )
    ).toBeVisible();

    await page.getByRole('button', { name: /apply calculated target/i }).click();

    await expect(page.getByLabel('Calories, protein, carbs, and fat updated')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /daily calorie target input/i })).toHaveValue(
      '1905'
    );
    await expect(
      page.getByRole('textbox', { name: /calculator current weight input/i })
    ).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const targets = JSON.parse(
            window.localStorage.getItem('calorie-tracker:targets') ?? '[]'
          ) as Array<{ maintenanceCalories?: number }>;
          return targets.at(-1)?.maintenanceCalories;
        })
      )
      .toBe(2455);
  });

  test('keeps calculator safety guidance readable in dark theme', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('button', { name: /open target calorie calculator/i }).click();

    await expect(page.getByText(/study sample was ages 19–78/)).toBeVisible();
    await expect(page.getByText(/largest source of maintenance-calorie uncertainty/)).toBeVisible();
    await expect(
      page.getByText('60+ min hard training daily plus a physical job or twice-daily training.')
    ).toBeVisible();
    await expect(page.getByTestId('calorie-calculator-disclaimer')).toBeVisible();
    await expect(page.getByText(/adults over 78 are not calculated/)).toBeVisible();
  });

  test('supports imperial body measurements when selected', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use imperial measurement system/i }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('button', { name: /open target calorie calculator/i }).click();
    await page.getByRole('button', { name: /i understand calorie calculator disclaimer/i }).click();
    await expect(page.getByText('Weight (lb)')).toBeVisible();
    await expect(page.getByText('Height (ft)')).toBeVisible();
    await expect(page.getByText('Height (in)')).toBeVisible();
    await page.getByRole('textbox', { name: /calculator current weight input/i }).fill('180');
    await page.getByRole('textbox', { name: /calculator height feet input/i }).fill('5');
    await page.getByRole('textbox', { name: /calculator height inches input/i }).fill('10');
    await page.getByRole('textbox', { name: /calculator age input/i }).fill('35');
    await page.getByRole('button', { name: /calculator goal lose weight/i }).click();
    await expect(page.getByText('Gradual limit: 2 lb per week.')).toBeVisible();
    await expect(page.getByText(/static 3,500 kcal\/lb estimate/)).toBeVisible();
    await page.getByRole('textbox', { name: /calculator weekly rate input/i }).fill('1');
    await page.getByRole('button', { name: /calculate target calories/i }).click();

    await expect(page.getByText('Estimated daily target: 1968 kcal/day')).toBeVisible();
    await expect(page.getByText(/The 3,500 kcal\/lb adjustment is a static/)).toBeVisible();
  });

  test('updates weekly diary details for the selected date on web', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('1000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await page.goto('/');
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('700');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByRole('button', { name: /previous day/i }).click();
    await expect(page.getByText('Yesterday')).toBeVisible();
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('700');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByRole('button', { name: /show weekly diary summary/i }).click();

    await expect(page.getByLabel('700 kcal average per day')).toBeVisible();

    await page.getByRole('button', { name: /next day/i }).click();
    await expect(page.getByTestId('diary-date-label')).toHaveText('Today');
    await expect(page.getByLabel('700 kcal average per day')).toBeVisible();
  });

  test('keeps the selected past-date target after saving a new target today', async ({ page }) => {
    await page.addInitScript(() => {
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      const formatDate = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'past-target',
            calories: 500,
            proteinG: null,
            carbsG: null,
            fatG: null,
            effectiveFrom: formatDate(yesterday),
          },
        ])
      );
    });

    await page.goto('/');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('500 kcal');

    await page.getByText('‹').click();
    await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-target-energy')).toHaveText('500 kcal');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('1000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByLabel('Calories, protein, carbs, and fat updated')).toBeVisible();

    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('tab', { name: /diary/i }).first().click();
    await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-target-energy')).toHaveText('500 kcal');
    await expect(page.getByText('1000 kcal', { exact: true })).toHaveCount(0);
  });
});
