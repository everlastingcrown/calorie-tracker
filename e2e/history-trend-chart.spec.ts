import { test, expect } from '@playwright/test';
import { openQuickAddFromRadial } from './helpers/diaryActions';

test.describe('History trend chart', () => {
  for (const increase of [true, false]) {
    test(`plots dated targets and exercise offsets on empty days in week and month views with increase=${increase}`, async ({
      page,
    }) => {
      await page.clock.setFixedTime(new Date('2026-09-19T12:00:00'));
      await page.addInitScript((increase) => {
        window.localStorage.setItem(
          'calorie-tracker:app-preferences',
          JSON.stringify({
            increaseTargetForPositiveExercise: increase,
            reduceTargetForNegativeExercise: false,
          })
        );
        window.localStorage.setItem(
          'calorie-tracker:targets',
          JSON.stringify([
            { id: 'old', calories: 2000, effectiveFrom: '2026-09-13' },
            { id: 'new', calories: 2200, effectiveFrom: '2026-09-18' },
          ])
        );
        window.localStorage.setItem(
          'calorie-tracker:burn-entries',
          JSON.stringify([
            {
              id: 'exercise',
              name: 'Walk',
              date: '2026-09-15',
              durationMinutes: 60,
              caloriesBurned: 400,
              createdAt: '2026-09-15T12:00:00.000Z',
            },
          ])
        );
      }, increase);
      await page.goto('/history');

      const targetLevels = async () => {
        const height = (await page.getByTestId('history-trend-plot').boundingBox())!.height;
        return page
          .getByTestId('history-trend-target-segment')
          .evaluateAll(
            (segments, plotHeight) =>
              segments
                .filter((segment) => (segment as HTMLElement).style.transform === 'rotate(0deg)')
                .map((segment) =>
                  Math.round(
                    (parseFloat((segment as HTMLElement).style.bottom) / plotHeight) * 3000
                  )
                ),
            height
          );
      };

      await expect.poll(targetLevels).toEqual([2000, 2000, 2400, 2000, 2000, 2200, 2200]);
      await page.getByRole('button', { name: 'Month', exact: true }).click();
      await expect(page.locator('[data-testid^="history-trend-dot-"]')).toHaveCount(6);
      await expect.poll(targetLevels).toEqual([2167]);
    });
  }

  test('renders measured connector lines between logged days', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.clock.setFixedTime(new Date('2026-09-15T12:00:00'));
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
    await expect(page.getByTestId('history-trend-y-label')).toHaveText([
      '0',
      '200',
      '400',
      '600',
      '800',
    ]);
    await expect(page.getByTestId('history-trend-segment').first()).toBeVisible();
    await expect(page.getByTestId('history-trend-target-segment').first()).toBeVisible();

    const plotBox = await page.getByTestId('history-trend-plot').boundingBox();
    const labelBoxes = await page.getByTestId('history-trend-y-label').evaluateAll((labels) =>
      labels.map((label) => {
        const box = label.getBoundingClientRect();
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
      })
    );
    expect(plotBox).not.toBeNull();
    expect(labelBoxes.every((box) => box.right <= plotBox!.x)).toBe(true);
    const topToBottomLabels = [...labelBoxes].sort((a, b) => a.top - b.top);
    expect(
      topToBottomLabels.every(
        (box, index) => index === 0 || topToBottomLabels[index - 1].bottom <= box.top
      )
    ).toBe(true);

    const emptyDayDot = page.getByRole('button', { name: /No entries/ }).first();
    await emptyDayDot.click();
    await expect(page.getByTestId('history-trend-tooltip')).toContainText('No entries');
    await expect(page.getByTestId('history-trend-tooltip')).not.toContainText('Your calories 0');

    const todayDot = page.getByRole('button', { name: /600 kcal/ });
    await todayDot.click();
    await expect(page.getByTestId('history-trend-tooltip')).toHaveText(/\w+ \d+ · 600 kcal/);
    await expect(page.getByTestId('history-trend-tooltip')).not.toContainText('target');
    await expect(page.getByTestId('history-trend-chart')).toHaveScreenshot(
      'history-trend-chart-small-screen.png',
      { maxDiffPixelRatio: 0.015 }
    );

    const todayWeekday = await page.evaluate(() => new Date().getDay());
    const diagonalSegment = page
      .getByTestId('history-trend-segment')
      .nth(Math.max(0, todayWeekday - 1));
    await expect(diagonalSegment).toBeVisible();
    const box = await diagonalSegment.boundingBox();

    expect(box?.width).toBeGreaterThan(plotBox!.width / 8);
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
