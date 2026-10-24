import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { openExerciseFromRadial } from './helpers/diaryActions';

test.describe('Calorie burn manual entry', () => {
  for (const finalized of [false, true]) {
    test(`labels the ${finalized ? 'finalized' : 'in-progress'} synced baseline in dark theme`, async ({
      page,
    }) => {
      await page.clock.setFixedTime(new Date('2026-09-19T18:00:00'));
      await page.addInitScript((finalized) => {
        const date = finalized ? '2026-09-18' : '2026-09-19';
        window.localStorage.setItem(
          'calorie-tracker:targets',
          JSON.stringify([{ id: 'baseline-target', calories: 2400, effectiveFrom: date }])
        );
        window.localStorage.setItem(
          'calorie-tracker:burn-entries',
          JSON.stringify([
            {
              id: 'baseline-burn',
              name: 'Synced baseline exercise',
              date,
              durationMinutes: 0,
              caloriesBurned: 2600,
              createdAt: `${date}T12:00:00`,
              syncedAt: `${date}T12:00:00`,
              sourceType: 'synced_total_calories',
              sourceName: 'Health Connect',
            },
          ])
        );
      }, finalized);

      await page.goto('/settings/display');
      await page.getByRole('button', { name: 'Use Dark theme' }).click();
      await page.goto('/');
      if (finalized) await page.getByRole('button', { name: 'Previous day' }).click();
      await page.getByRole('button', { name: 'Synced baseline exercise details' }).click();

      const label = finalized
        ? 'End-of-day goal-excluded target'
        : 'Goal-excluded target to sync time';
      const otherLabel = finalized
        ? 'Goal-excluded target to sync time'
        : 'End-of-day goal-excluded target';
      const baselineRow = page.getByText(label, { exact: true }).locator('..');
      await expect(baselineRow).toContainText(finalized ? '2400 kcal' : '1200 kcal');
      await expect(page.getByText(otherLabel, { exact: true })).toHaveCount(0);
    });
  }

  for (const increase of [false, true]) {
    for (const reduce of [false, true]) {
      test(`scopes health suppression with increase=${increase} and reduce=${reduce}`, async ({
        page,
      }) => {
        await page.clock.setFixedTime(new Date('2026-09-19T12:00:00'));
        await page.addInitScript(
          ({ increase, reduce }) => {
            const date = '2026-09-19';
            window.localStorage.setItem(
              'calorie-tracker:app-preferences',
              JSON.stringify({
                increaseTargetForPositiveExercise: increase,
                reduceTargetForNegativeExercise: reduce,
              })
            );
            window.localStorage.setItem(
              'calorie-tracker:targets',
              JSON.stringify([{ id: 'target', calories: 2100, effectiveFrom: date }])
            );
            window.localStorage.setItem(
              'calorie-tracker:burn-entries',
              JSON.stringify(
                [
                  { id: 'manual', name: 'Manual walk', caloriesBurned: 300, sourceType: 'manual' },
                  { id: 'legacy', name: 'Legacy walk', caloriesBurned: 100 },
                  {
                    id: 'active',
                    name: 'Health active',
                    caloriesBurned: 200,
                    sourceType: 'synced_active_calories',
                  },
                  {
                    id: 'positive',
                    name: 'Positive health offset',
                    caloriesBurned: 1250,
                    sourceType: 'synced_total_calories',
                  },
                  {
                    id: 'negative',
                    name: 'Negative health offset',
                    caloriesBurned: 850,
                    sourceType: 'synced_total_calories',
                  },
                ].map((entry) => ({
                  ...entry,
                  date,
                  durationMinutes: 30,
                  createdAt: `${date}T12:00:00`,
                  syncedAt: `${date}T12:00:00`,
                }))
              )
            );
          },
          { increase, reduce }
        );
        await page.goto('/');
        const budget = 2500 + (increase ? 400 : 0) - (reduce ? 200 : 0);
        await expect(page.getByTestId('diary-target-energy')).toHaveText(`${budget} kcal`);
        const exerciseTotal = budget - 2100;
        await expect(page.getByTestId('exercise-category-total')).toHaveText(
          `${exerciseTotal > 0 ? '+' : ''}${exerciseTotal} kcal`
        );
        await expect(page.getByText('Does not count toward target', { exact: true })).toHaveCount(
          (increase ? 0 : 2) + (reduce ? 0 : 1)
        );
        await page.reload();
        await expect(page.getByTestId('diary-target-energy')).toHaveText(`${budget} kcal`);
      });
    }
  }

  test('wraps a long exercise description in the diary and details sheet', async ({ page }) => {
    const longName =
      '45 min easy jog with four 30 second hill sprints followed by a gentle stretching cooldown';

    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript((name) => {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

      window.localStorage.setItem(
        'calorie-tracker:burn-entries',
        JSON.stringify([
          {
            id: 'long-exercise-name',
            name,
            date,
            durationMinutes: 60,
            caloriesBurned: 420,
            createdAt: `${date}T12:00:00.000Z`,
            sourceType: 'synced_total_calories',
            syncedAt: `${date}T12:00:00.000Z`,
            sourceName: 'Health Connect',
          },
        ])
      );
    }, longName);

    await page.goto('/');

    const diaryName = page.getByTestId('exercise-entry-name-long-exercise-name');
    await expect(diaryName).toHaveText(longName);
    await expect(diaryName).not.toHaveCSS('text-overflow', 'ellipsis');
    await expect
      .poll(async () =>
        diaryName.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getClientRects().length > 1;
        })
      )
      .toBe(true);
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
        )
      )
      .toBe(true);

    await page.getByRole('button', { name: `${longName} details` }).click();

    const detailsName = page.getByTestId('exercise-details-name');
    await expect(detailsName).toHaveText(longName);
    await expect(detailsName).not.toHaveCSS('text-overflow', 'ellipsis');
    await expect
      .poll(async () =>
        detailsName.evaluate((element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getClientRects().length > 1;
        })
      )
      .toBe(true);
  });

  test('logs manual exercise with health adjustments disabled without reducing current calories', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          increaseTargetForPositiveExercise: false,
          reduceTargetForNegativeExercise: false,
        })
      );
      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([{ id: 'manual-target', calories: 2100, effectiveFrom: '2020-01-01' }])
      );
    });
    await page.goto('/');

    await openExerciseFromRadial(page);
    await page.getByRole('button', { name: /Use Walking preset/i }).click();
    await page.getByLabel(/Exercise duration minutes input/i).fill('60');

    await expect(page.getByLabel(/Calories burned input/i)).toHaveValue('210');

    await page.getByRole('button', { name: /Add exercise to diary/i }).click();

    await expect(page.getByText('Walking').first()).toBeVisible();
    await expect(page.getByText('210 kcal').first()).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('0');
    await expect(page.getByTestId('diary-current-energy-unit')).toHaveText('kcal');
    await expect(page.getByText(/0 kcal\s+intake/)).toHaveCount(0);
    await expect(page.getByText(/210 kcal\s+exercise/)).toHaveCount(0);
    await expect(page.getByText('+210 kcal').first()).toBeVisible();
    await expect(page.getByTestId('diary-target-energy')).toHaveText('2310 kcal');
    await expect(page.getByText('-210 kcal net')).toHaveCount(0);

    await page.getByRole('button', { name: /Edit Walking exercise/i }).click();
    await page.getByLabel(/Exercise name input/i).fill('Evening walk');
    await page.getByLabel(/Exercise duration minutes input/i).fill('45');
    await page.getByLabel(/Calories burned input/i).fill('175');
    await page.getByRole('button', { name: /Save exercise changes/i }).click();

    await expect(page.getByText('Evening walk').first()).toBeVisible();
    await expect(page.getByText('175 kcal').first()).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('0');
    await expect(page.getByTestId('diary-current-energy-unit')).toHaveText('kcal');
    await expect(page.getByText(/175 kcal\s+exercise/)).toHaveCount(0);
    await expect(page.getByText('+175 kcal').first()).toBeVisible();
    await expect(page.getByTestId('diary-target-energy')).toHaveText('2275 kcal');
    await expect(page.getByText('-175 kcal net')).toHaveCount(0);

    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();

    const periodTotalCard = page.getByText('Period total').locator('..');
    await expect(periodTotalCard).toContainText('0 kcal');
    await expect(periodTotalCard).not.toContainText('-175');

    await page.getByRole('button', { name: /Export history as CSV/i }).click();
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download calorie history CSV/i }).click();
    const download = await downloadPromise;
    const csvPath = await download.path();
    expect(csvPath).not.toBeNull();

    const csv = await readFile(csvPath!, 'utf8');
    expect(csv).toContain('Date,Consumed Calories,Exercise Calories Burned,Net Calories');
    expect(csv).toContain(',0,175,-175');
  });

  test('shows synced total calories relative to the goal-excluded target', async ({ page }) => {
    await page.addInitScript(() => {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      // TDEE interpolation is calculated against the selected local calendar day.
      // Keep noon local while retaining a valid ISO 8601 timestamp in every browser timezone.
      const offsetMinutes = -today.getTimezoneOffset();
      const offsetSign = offsetMinutes >= 0 ? '+' : '-';
      const offsetHours = String(Math.floor(Math.abs(offsetMinutes) / 60)).padStart(2, '0');
      const offsetRemainder = String(Math.abs(offsetMinutes) % 60).padStart(2, '0');
      const syncedAt = `${date}T12:00:00.000${offsetSign}${offsetHours}:${offsetRemainder}`;
      const importedAt = `${date}T23:59:00.000Z`;

      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'target-1',
            calories: 1900,
            maintenanceCalories: 2400,
            goalAdjustmentCalories: -500,
            proteinG: null,
            carbsG: null,
            fatG: null,
            effectiveFrom: date,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:burn-entries',
        JSON.stringify([
          {
            id: `health-google-fit-${date}`,
            name: 'Google Fit TDEE offset',
            date,
            durationMinutes: 0,
            caloriesBurned: 2600,
            createdAt: importedAt,
            sourceType: 'synced_total_calories',
            syncedAt,
            sourceName: 'Google Fit',
          },
        ])
      );
    });

    await page.goto('/');

    await expect(page.getByText('Google Fit TDEE offset')).toBeVisible();
    await expect(
      page.getByText(
        '2600 kcal synced total - 1200 kcal interpolated goal-excluded target = 1400 kcal offset.'
      )
    ).toBeVisible();
    await expect(page.getByText(/1400 kcal\s+exercise/)).toHaveCount(0);
    await expect(page.getByTestId('diary-target-energy')).toHaveText('3300 kcal');
    await expect(page.getByTestId('diary-calorie-progress-under-target')).toBeVisible();

    await page.getByRole('button', { name: /Google Fit TDEE offset details/i }).click();

    await expect(page.getByText('Target offset calculation')).toBeVisible();
    await expect(page.getByText('Source sync time', { exact: true })).toBeVisible();
    await expect(
      page.getByText('Goal-excluded target to sync time', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('Calories relative to goal-excluded target', { exact: true })
    ).toBeVisible();
    await expect(page.getByText('Displayed offset', { exact: true })).toBeVisible();
  });

  test('applies active provider burn to the bar without counting a provider child twice', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const syncedAt = `${date}T23:59:59.000Z`;

      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'target-1',
            calories: 500,
            maintenanceCalories: 500,
            proteinG: null,
            carbsG: null,
            fatG: null,
            effectiveFrom: date,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'provider-offset-food',
            name: 'Provider offset meal',
            caloriesPer100g: 450,
            proteinPer100g: null,
            carbsPer100g: null,
            fatPer100g: null,
            servingSizeG: null,
            barcode: null,
            source: 'user',
            createdAt: `${date}T08:00:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'provider-offset-entry',
            foodId: 'provider-offset-food',
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: `${date}T08:30:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:burn-entries',
        JSON.stringify([
          {
            id: 'google-total',
            name: 'Google Fit total',
            date,
            durationMinutes: 0,
            caloriesBurned: 600,
            createdAt: syncedAt,
            sourceType: 'synced_total_calories',
            syncedAt,
            sourceName: 'Google Fit',
          },
          {
            id: 'google-active-child',
            name: 'Google Fit active calories',
            date,
            durationMinutes: 0,
            caloriesBurned: 100,
            createdAt: syncedAt,
            sourceType: 'synced_active_calories',
            syncedAt,
            sourceName: 'Google Fit',
          },
          {
            id: 'garmin-active',
            name: 'Garmin active calories',
            date,
            durationMinutes: 0,
            caloriesBurned: 50,
            createdAt: syncedAt,
            sourceType: 'synced_active_calories',
            syncedAt,
            sourceName: 'Garmin',
          },
        ])
      );
    });

    await page.goto('/');

    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('450');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('650 kcal');
    await expect
      .poll(async () => {
        const bar = await page.getByTestId('diary-calorie-progress-bar').boundingBox();
        const filled = await page.getByTestId('diary-calorie-progress-within-target').boundingBox();
        return bar && filled ? filled.width / bar.width : 0;
      })
      .toBeCloseTo(450 / 650, 2);
  });

  test('keeps synced active exercise separate from daily and weekly diary calories', async ({
    page,
  }) => {
    const dailyIntakeCalories = 500;

    await page.addInitScript(() => {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'sync-test-food',
            name: 'Recovery bowl',
            caloriesPer100g: 500,
            proteinPer100g: 20,
            carbsPer100g: 60,
            fatPer100g: 12,
            servingSizeG: null,
            barcode: null,
            source: 'user',
            createdAt: `${date}T07:00:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'sync-test-diary-entry',
            foodId: 'sync-test-food',
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: `${date}T08:00:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:burn-entries',
        JSON.stringify([
          {
            id: `health-fitbit-via-health-connect-${date}`,
            name: 'Health Connect active calories',
            date,
            durationMinutes: 60,
            caloriesBurned: 180,
            createdAt: `${date}T09:00:00.000Z`,
            sourceType: 'synced_active_calories',
            syncedAt: `${date}T09:00:00.000Z`,
            sourceName: 'Fitbit via Health Connect',
          },
        ])
      );
    });

    await page.goto('/');

    await expect(page.getByTestId('diary-current-energy-value')).toHaveText(
      String(dailyIntakeCalories)
    );
    await expect(page.getByTestId('diary-current-energy-unit')).toHaveText('kcal');
    await expect(page.getByText(/500 kcal\s+intake/)).toHaveCount(0);
    await expect(page.getByText(/180 kcal\s+exercise/)).toHaveCount(0);
    await expect(page.getByText('+180 kcal').first()).toBeVisible();
    await expect(page.getByText('320 kcal net')).toHaveCount(0);
    await expect(page.getByText('Health Connect active calories')).toBeVisible();
    await expect(
      page.getByText('Active calories · 60 min · Fitbit via Health Connect')
    ).toBeVisible();

    await page.getByRole('button', { name: /Health Connect active calories details/i }).click();
    await expect(page.getByText('Health Connect · Active calories')).toBeVisible();
    await expect(page.getByText('Type', { exact: true })).toBeVisible();
    await expect(page.getByText('Duration', { exact: true })).toBeVisible();
    await expect(page.getByText('Source', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Close exercise details/i }).click();

    await page.getByRole('button', { name: /show weekly diary summary/i }).click();
    await expect(page.getByText(`${dailyIntakeCalories} kcal/day`)).toBeVisible();
  });

  for (const { units, budget } of [
    { units: 'imperial', budget: '600 kcal' },
    { units: 'metric', budget: '2510 kJ' },
  ] as const) {
    test(`adjusts remaining budget after exercise in ${units === 'metric' ? 'kJ' : 'kcal'} view`, async ({
      page,
    }) => {
      await page.addInitScript(
        ({ units }) => {
          const today = new Date();
          const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

          window.localStorage.setItem(
            'calorie-tracker:app-preferences',
            JSON.stringify({
              units,
              measurementSystem: 'metric',
              theme: 'system',
              countryCode: null,
            })
          );
          window.localStorage.setItem(
            'calorie-tracker:targets',
            JSON.stringify([
              {
                id: 'target-1',
                calories: 500,
                proteinG: null,
                carbsG: null,
                fatG: null,
                effectiveFrom: date,
              },
            ])
          );
          window.localStorage.setItem(
            'calorie-tracker:foods',
            JSON.stringify([
              {
                id: 'exercise-budget-food',
                name: 'Pre-run oats',
                caloriesPer100g: 450,
                proteinPer100g: 12,
                carbsPer100g: 70,
                fatPer100g: 8,
                servingSizeG: null,
                barcode: null,
                source: 'user',
                createdAt: `${date}T07:00:00.000Z`,
              },
            ])
          );
          window.localStorage.setItem(
            'calorie-tracker:diary-entries',
            JSON.stringify([
              {
                id: 'exercise-budget-diary-entry',
                foodId: 'exercise-budget-food',
                date,
                mealType: 'breakfast',
                quantityG: 100,
                createdAt: `${date}T08:00:00.000Z`,
              },
            ])
          );
          window.localStorage.setItem(
            'calorie-tracker:burn-entries',
            JSON.stringify([
              {
                id: 'exercise-budget-burn',
                name: 'Morning run',
                date,
                durationMinutes: 30,
                caloriesBurned: 100,
                createdAt: `${date}T09:00:00.000Z`,
              },
            ])
          );
        },
        { units }
      );

      await page.goto('/');

      await expect(page.getByTestId('diary-target-energy')).toHaveText(budget);
      await expect(page.getByTestId('diary-calorie-progress-under-target')).toBeVisible();
      await expect(page.getByText(/adjusts remaining/i)).toHaveCount(0);
    });
  }

  test('scrolls overflowing synced exercise details while Done stays reachable', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    await page.addInitScript(() => {
      const today = new Date();
      const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      const syncedAt = `${date}T12:00:00.000Z`;
      const importedAt = `${date}T23:59:00.000Z`;

      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'target-1',
            calories: 2400,
            proteinG: null,
            carbsG: null,
            fatG: null,
            effectiveFrom: date,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:burn-entries',
        JSON.stringify([
          {
            id: `health-garmin-${date}`,
            name: 'Garmin Health Connect TDEE offset',
            date,
            durationMinutes: 0,
            caloriesBurned: 1800,
            createdAt: importedAt,
            sourceType: 'synced_total_calories',
            syncedAt,
            sourceName: 'Garmin Health Connect',
            syncDetails: Array.from({ length: 8 }, (_, index) => ({
              recordType: 'TotalCaloriesBurned',
              startTime: `${date}T${String(index).padStart(2, '0')}:00:00.000Z`,
              endTime: `${date}T${String(index + 1).padStart(2, '0')}:00:00.000Z`,
              calories: 200 + index,
              source: 'com.garmin.android.apps.connectmobile',
              modifiedAt: `${date}T${String(index + 1).padStart(2, '0')}:01:00.000Z`,
              usedInImport: true,
            })),
          },
        ])
      );
    });

    await page.goto('/');
    await page.getByRole('button', { name: /Garmin Health Connect TDEE offset details/i }).click();

    const doneButton = page.getByRole('button', { name: /Close exercise details/i });
    await expect(doneButton).toBeVisible();
    await expect(doneButton).toBeInViewport();
    await expect(
      page.getByText('Synced record 8 modified time', { exact: true })
    ).not.toBeInViewport();

    const scrollRegion = page.getByTestId('exercise-details-breakdown-scroll');
    const scrollMetrics = await scrollRegion.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
      return {
        clientHeight: element.clientHeight,
        scrollHeight: element.scrollHeight,
        scrollTop: element.scrollTop,
      };
    });
    expect(scrollMetrics.scrollHeight).toBeGreaterThan(scrollMetrics.clientHeight);
    expect(scrollMetrics.scrollTop).toBeGreaterThan(0);

    await expect(page.getByText('Synced record 8 modified time', { exact: true })).toBeInViewport();
    await expect(doneButton).toBeInViewport();
  });
});

for (const sourceName of ['Apple Health', 'Google Fit']) {
  test(`updates excluded ${sourceName} exercise totals and details when toggled in dark theme`, async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-09-19T12:00:00'));
    await page.addInitScript((sourceName) => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          increaseTargetForPositiveExercise: false,
        })
      );
      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([{ id: 'target', calories: 2100, effectiveFrom: '2026-09-19' }])
      );
      window.localStorage.setItem(
        'calorie-tracker:burn-entries',
        JSON.stringify([
          {
            id: 'synced',
            name: `${sourceName} exercise`,
            sourceName,
            sourceType: 'synced_active_calories',
            caloriesBurned: 300,
            date: '2026-09-19',
            durationMinutes: 30,
            createdAt: '2026-09-19T12:00:00',
          },
        ])
      );
    }, sourceName);
    await page.goto('/');
    const exerciseRow = page.getByRole('button', { name: `${sourceName} exercise details` });
    await expect(exerciseRow).toContainText('Does not count toward target');
    await expect(exerciseRow).toContainText('+300 kcal');
    await expect(page.getByTestId('exercise-category-total')).toHaveText('0 kcal');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('2100 kcal');
    await exerciseRow.click();
    await expect(
      page.getByText('Does not count toward target', { exact: true }).last()
    ).toBeVisible();
    await expect(page.getByText('300 kcal', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Close exercise details' }).click();

    await page.getByRole('tab', { name: /settings/i }).click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.goBack();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page
      .getByRole('switch', { name: /increase calorie target for positive exercise offsets/i })
      .check();
    await page.goBack();
    await page.getByRole('tab', { name: /diary/i }).click();
    await expect(exerciseRow).not.toContainText('Does not count toward target');
    await expect(page.getByTestId('exercise-category-total')).toHaveText('+300 kcal');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('2400 kcal');
    await exerciseRow.click();
    await expect(page.getByText('Does not count toward target', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Close exercise details' }).click();

    await page.getByRole('tab', { name: /settings/i }).click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page
      .getByRole('switch', { name: /increase calorie target for positive exercise offsets/i })
      .uncheck();
    await page.goBack();
    await page.getByRole('tab', { name: /diary/i }).click();
    await expect(exerciseRow).toContainText('Does not count toward target');
    await expect(page.getByTestId('exercise-category-total')).toHaveText('0 kcal');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('2100 kcal');
    await exerciseRow.click();
    await expect(
      page.getByText('Does not count toward target', { exact: true }).last()
    ).toBeVisible();
  });
}
