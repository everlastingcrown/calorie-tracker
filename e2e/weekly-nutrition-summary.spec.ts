import { test, expect } from '@playwright/test';

test.describe('Weekly nutrition summary', () => {
  test('shows current week aggregates and paginates to previous weeks', async ({ page }) => {
    await page.addInitScript(() => {
      const formatDate = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const dateOffset = (date: Date, days: number) => {
        const next = new Date(date);
        next.setDate(next.getDate() + days);
        return next;
      };
      const today = new Date();
      const weekStart = new Date(today);
      weekStart.setDate(today.getDate() - today.getDay());
      const secondWeekDay = dateOffset(weekStart, 1);
      const previousWeek = dateOffset(weekStart, -1);

      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'summary-food',
            name: 'Summary bowl',
            caloriesPer100g: 700,
            proteinPer100g: 21,
            carbsPer100g: 35,
            fatPer100g: 14,
            servingSizeG: null,
            barcode: null,
            source: 'user',
            createdAt: '2026-05-01T00:00:00.000Z',
          },
          {
            id: 'previous-food',
            name: 'Previous bowl',
            caloriesPer100g: 900,
            proteinPer100g: 20,
            carbsPer100g: 40,
            fatPer100g: 20,
            servingSizeG: null,
            barcode: null,
            source: 'user',
            createdAt: '2026-05-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'entry-week-start',
            foodId: 'summary-food',
            date: formatDate(weekStart),
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: `${formatDate(weekStart)}T08:00:00.000Z`,
          },
          {
            id: 'entry-second-week-day',
            foodId: 'summary-food',
            date: formatDate(secondWeekDay),
            mealType: 'dinner',
            quantityG: 50,
            createdAt: `${formatDate(secondWeekDay)}T18:00:00.000Z`,
          },
          {
            id: 'entry-previous-week',
            foodId: 'previous-food',
            date: formatDate(previousWeek),
            mealType: 'lunch',
            quantityG: 100,
            createdAt: `${formatDate(previousWeek)}T12:00:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'summary-target',
            calories: 300,
            proteinG: null,
            carbsG: null,
            fatG: null,
            effectiveFrom: formatDate(dateOffset(today, -30)),
          },
        ])
      );
    });

    const expectedWeekAverage = Math.round(1050 / 2);
    const expectedDifference = expectedWeekAverage - 300;

    await page.goto('/');
    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();

    const weeklyNutrition = page.getByTestId('weekly-nutrition-card');

    const selectedWeekHeader = page.getByTestId('history-selected-week-header');
    const trendCard = page.getByTestId('history-trend-card');
    const selectedWeekSurface = page.getByTestId('history-selected-week-surface');

    await expect(page.getByTestId('history-selected-week-label')).toHaveAttribute(
      'aria-label',
      /Selected week: .+/
    );
    await expect(selectedWeekSurface).toHaveCSS('border-left-color', 'rgb(167, 243, 208)');

    for (const viewport of [
      { width: 320, height: 640 },
      { width: 768, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      const headerBox = await selectedWeekHeader.boundingBox();
      const trendBox = await trendCard.boundingBox();
      const nutritionBox = await weeklyNutrition.boundingBox();
      if (!headerBox || !trendBox || !nutritionBox) {
        throw new Error('Selected-week History content was not measurable');
      }
      expect(headerBox.y + headerBox.height).toBeLessThanOrEqual(trendBox.y);
      expect(trendBox.y + trendBox.height).toBeLessThanOrEqual(nutritionBox.y);
    }

    await expect(page.getByText('Weekly nutrition')).toBeVisible();
    await expect(
      weeklyNutrition.getByText(String(expectedWeekAverage), { exact: true })
    ).toBeVisible();
    await expect(page.getByText(`${expectedDifference} kcal over target`)).toBeVisible();
    await expect(page.getByText(/P 15.8g .* C 26.3g .* F 10.5g/)).toBeVisible();
    await expect(page.getByText(/24% protein .* 40% carbs .* 36% fat/)).toBeVisible();
    await expect(weeklyNutrition.getByText('Best day')).toHaveCount(0);
    await expect(weeklyNutrition.getByText('Worst day')).toHaveCount(0);

    const barGeometry = await weeklyNutrition
      .locator('[data-testid^="weekly-nutrition-bar-"]')
      .evaluateAll((bars) =>
        bars.map((bar) => {
          const plot = bar.parentElement;
          const label = plot?.nextElementSibling;
          const barRect = bar.getBoundingClientRect();
          const plotRect = plot?.getBoundingClientRect();
          const labelRect = label?.getBoundingClientRect();
          return {
            barTop: barRect.top,
            barBottom: barRect.bottom,
            plotTop: plotRect?.top ?? 0,
            plotBottom: plotRect?.bottom ?? 0,
            labelTop: labelRect?.top ?? 0,
          };
        })
      );
    expect(barGeometry.length).toBe(7);
    for (const geometry of barGeometry) {
      expect(geometry.barTop).toBeGreaterThanOrEqual(geometry.plotTop - 0.5);
      expect(geometry.barBottom).toBeLessThanOrEqual(geometry.plotBottom + 0.5);
      expect(geometry.plotBottom).toBeLessThanOrEqual(geometry.labelTop + 0.5);
    }

    const firstTrendDate = await page
      .locator('[data-testid^="history-trend-dot-"]')
      .first()
      .getAttribute('data-testid');
    const previousWeek = page.getByRole('button', {
      name: /previous weekly nutrition summary/i,
    });
    await previousWeek.focus();
    await page.keyboard.press('Enter');

    await expect(weeklyNutrition.getByText('900', { exact: true })).toBeVisible();
    await expect(page.getByText('600 kcal over target')).toBeVisible();
    await expect(weeklyNutrition.getByText('Best day')).toHaveCount(0);
    await expect(weeklyNutrition.getByText('Worst day')).toHaveCount(0);
    await expect
      .poll(() =>
        page.locator('[data-testid^="history-trend-dot-"]').first().getAttribute('data-testid')
      )
      .not.toBe(firstTrendDate);
  });
});
