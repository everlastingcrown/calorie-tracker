import { test, expect } from '@playwright/test';

test.describe('Diary information density', () => {
  test('prioritizes add food and tucks meal secondary actions behind more', async ({ page }) => {
    await page.goto('/');

    const breakfastSection = page.getByTestId('meal-section-breakfast');
    await expect(
      breakfastSection.getByRole('button', { name: /add food from library to breakfast/i })
    ).toBeVisible();
    await expect(
      breakfastSection.getByRole('button', { name: /more actions for breakfast/i })
    ).toBeVisible();
    await expect(
      breakfastSection.getByRole('button', { name: /quick add calories to breakfast/i })
    ).toHaveCount(0);

    await breakfastSection.getByRole('button', { name: /more actions for breakfast/i }).click();

    await expect(
      breakfastSection.getByRole('button', { name: /quick add calories to breakfast/i })
    ).toBeVisible();

    await page.getByRole('button', { name: /previous day/i }).click();

    await expect(
      breakfastSection.getByRole('button', { name: /quick add calories to breakfast/i })
    ).toHaveCount(0);
    await expect(page.getByTestId('diary-date-label')).toHaveText('Yesterday');

    await breakfastSection.getByRole('button', { name: /more actions for breakfast/i }).click();
    await breakfastSection
      .getByRole('button', { name: /quick add calories to breakfast/i })
      .click();

    await expect(
      page.getByRole('dialog').getByRole('textbox', { name: 'Calories input' })
    ).toBeVisible();
  });

  test('swipes through calorie summaries and keeps saved meals collapsible', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByText('Today').first()).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('0');
    await expect(page.getByTestId('diary-current-energy-unit')).toHaveText('kcal');
    await expect(page.getByText('Current').first()).toBeVisible();
    await expect(page.getByText('Breakfast').first()).toBeVisible();
    await expect(page.getByText('Lunch').first()).toBeVisible();
    await expect(page.getByText('Dinner').first()).toBeVisible();
    const exerciseHeading = page.getByText('Exercise', { exact: true }).first();
    await expect(exerciseHeading).toBeAttached();

    for (const meal of ['Breakfast', 'Lunch', 'Dinner']) {
      const mealHeading = page.getByText(meal).first();
      const exerciseElement = await exerciseHeading.elementHandle();
      if (!exerciseElement) throw new Error('Exercise heading was not measurable');

      await expect
        .poll(async () =>
          mealHeading.evaluate(
            (heading, exercise) =>
              Boolean(heading.compareDocumentPosition(exercise) & Node.DOCUMENT_POSITION_FOLLOWING),
            exerciseElement
          )
        )
        .toBe(true);
    }

    await expect(page.getByText('Weekly average')).toHaveCount(0);
    await expect(page.getByText('Macros', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Saved Meals')).toBeVisible();
    await expect(page.getByRole('button', { name: /expand saved meals/i })).toBeVisible();
    await expect(page.getByTestId('home-nutrition-summary-card')).toHaveCount(0);
    await expect(page.getByText(/^Details$/)).toHaveCount(0);

    const summary = page.getByTestId('diary-summary-swipe-area');
    const summaryBox = await summary.boundingBox();
    if (!summaryBox) throw new Error('Diary summary was not measurable');

    const summaryY = summaryBox.y + summaryBox.height / 2;
    await page.mouse.move(summaryBox.x + summaryBox.width * 0.8, summaryY);
    await page.mouse.down();
    await page.mouse.move(summaryBox.x + summaryBox.width * 0.2, summaryY, { steps: 6 });
    await page.mouse.up();

    await expect(page.getByText('Macros', { exact: true })).toBeVisible();
    await expect(page.getByText('Weekly average')).toHaveCount(0);
    await expect(page.getByTestId('diary-current-energy-value')).toHaveCount(0);

    const detail = page.getByTestId('diary-summary-detail-swipe-area');
    const detailBox = await detail.boundingBox();
    if (!detailBox) throw new Error('Diary summary detail was not measurable');

    const paginationBox = await page.getByTestId('diary-summary-pagination').boundingBox();
    if (!paginationBox) throw new Error('Diary summary pagination was not measurable');
    expect(detailBox.y + detailBox.height).toBeLessThanOrEqual(paginationBox.y);

    const detailY = detailBox.y + detailBox.height / 2;
    await page.mouse.move(detailBox.x + detailBox.width * 0.8, detailY);
    await page.mouse.down();
    await page.mouse.move(detailBox.x + detailBox.width * 0.2, detailY, { steps: 6 });
    await page.mouse.up();

    await expect(page.getByText('Weekly average')).toBeVisible();
    await expect(page.getByText('—/day')).toBeVisible();
    await expect(page.getByText('Macros', { exact: true })).toHaveCount(0);

    const summaryPageButtons = page.getByTestId('diary-summary-pagination').getByRole('button');
    await expect(summaryPageButtons).toHaveCount(3);
    await expect(summaryPageButtons.nth(0)).toHaveAccessibleName('Show calories diary summary');
    await expect(summaryPageButtons.nth(1)).toHaveAccessibleName('Show macros diary summary');
    await expect(summaryPageButtons.nth(2)).toHaveAccessibleName('Show weekly diary summary');

    const savedMeals = page.getByTestId('quick-add-saved-meals-category');
    await savedMeals.getByRole('button', { name: /expand saved meals/i }).click();
    await expect(savedMeals.getByText('Save a meal combo for one-tap logging')).toBeVisible();
    await savedMeals.getByRole('button', { name: /collapse saved meals/i }).click();
    await expect(savedMeals.getByText('Save a meal combo for one-tap logging')).toHaveCount(0);
    await page.reload();
    await expect(savedMeals.getByRole('button', { name: /expand saved meals/i })).toBeVisible();
    await expect(savedMeals.getByText('Save a meal combo for one-tap logging')).toHaveCount(0);
  });

  test('averages logged days against their exercise-adjusted daily targets', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          increaseTargetForPositiveExercise: false,
          reduceTargetForNegativeExercise: false,
        })
      );
      const formatDate = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      const targetStart = new Date(today);
      targetStart.setDate(today.getDate() - 30);
      const todayDate = formatDate(today);
      const yesterdayDate = formatDate(yesterday);

      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'weekly-average-food',
            name: 'Weekly average food',
            caloriesPer100g: 1000,
            proteinPer100g: null,
            carbsPer100g: null,
            fatPer100g: null,
            servingSizeG: null,
            barcode: null,
            source: 'user',
            createdAt: `${yesterdayDate}T08:00:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'weekly-average-today',
            foodId: 'weekly-average-food',
            date: todayDate,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: `${todayDate}T08:00:00.000Z`,
          },
          {
            id: 'weekly-average-yesterday',
            foodId: 'weekly-average-food',
            date: yesterdayDate,
            mealType: 'dinner',
            quantityG: 200,
            createdAt: `${yesterdayDate}T18:00:00.000Z`,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'weekly-average-target',
            calories: 1500,
            proteinG: null,
            carbsG: null,
            fatG: null,
            effectiveFrom: formatDate(targetStart),
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:burn-entries',
        JSON.stringify([
          {
            id: 'weekly-average-exercise',
            name: 'Run',
            date: todayDate,
            durationMinutes: 45,
            caloriesBurned: 500,
            createdAt: `${todayDate}T09:00:00.000Z`,
          },
        ])
      );
    });

    await page.goto('/');
    await page.getByRole('button', { name: /show weekly diary summary/i }).click();

    await expect(page.getByText('1500 kcal/day')).toBeVisible();
    await expect(page.getByLabel('1500 kcal average per day, 250 kcal under target')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /1000 kcal, 2000 kcal target, selected/i })
    ).toBeVisible();
  });

  for (const width of [320, 390]) {
    test(`keeps all diary summaries the same height at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');

      const summary = page.getByTestId('diary-summary-swipe-area');
      const calorieHeight = (await summary.boundingBox())?.height;
      expect(calorieHeight).toBe(80);

      await page.getByRole('button', { name: /show macros diary summary/i }).click();
      expect((await summary.boundingBox())?.height).toBe(calorieHeight);

      await page.getByRole('button', { name: /show weekly diary summary/i }).click();
      expect((await summary.boundingBox())?.height).toBe(calorieHeight);
      await expect(page.getByLabel(/daily calorie totals for the last seven days/i)).toBeVisible();
    });
  }
});
