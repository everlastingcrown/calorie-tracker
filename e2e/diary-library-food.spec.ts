import { test, expect } from '@playwright/test';

test.describe('Diary library foods', () => {
  test.describe.configure({ mode: 'serial' });

  test('wraps the complete food name in search and diary rows', async ({ page }) => {
    const longName =
      'Stone-ground whole grain breakfast oats with toasted almonds and dried strawberries';

    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript((name) => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          mealTypeTimeBuckets: [{ startTime: '00:00', endTime: '23:59', mealType: 'breakfast' }],
        })
      );
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'long-name-food',
            name,
            caloriesPer100g: 210,
            proteinPer100g: 8,
            carbsPer100g: 32,
            fatPer100g: 6,
            quality: 'high',
            servingSizeG: 100,
            barcode: null,
            source: 'user',
            createdAt: '2026-08-03T00:00:00.000Z',
          },
        ])
      );
    }, longName);

    await page.goto('/');
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('stone-ground');

    const searchName = page.getByText(longName, { exact: true });
    await expect(searchName).toBeVisible();
    await expect(searchName).not.toHaveCSS('text-overflow', 'ellipsis');
    await page.getByRole('button', { name: new RegExp(`select ${longName}`, 'i') }).click();
    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    const diaryName = page
      .getByTestId('meal-section-breakfast')
      .getByText(longName, { exact: true });
    await expect(diaryName).toBeVisible();
    await expect(diaryName).not.toHaveCSS('text-overflow', 'ellipsis');
  });

  test('opens the food library from a meal and logs the food to that meal', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          mealTypeTimeBuckets: [{ startTime: '00:00', endTime: '23:59', mealType: 'breakfast' }],
        })
      );
    });
    await page.goto('/');

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();
    await page.getByPlaceholder(/chicken breast/i).fill('Lunch Library Beans');
    await page.getByRole('textbox', { name: /calories/i }).fill('160');
    await page.getByPlaceholder('100').fill('100');
    await page.getByText('Add to diary').click();

    await page.getByRole('button', { name: /add food from library to lunch/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('lunch library');
    await page.getByRole('button', { name: /select lunch library beans/i }).click();
    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    await expect(
      page.getByTestId('meal-section-lunch').getByText('Lunch Library Beans')
    ).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth
        )
      )
      .toBe(true);
  });

  test('logs a saved library food to a past selected date', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();
    await page.getByPlaceholder(/chicken breast/i).fill('Past Date Oats');
    await page.getByRole('textbox', { name: /calories/i }).fill('190');
    await page.getByPlaceholder('100').fill('50');
    await page.getByText('Add to diary').click();

    await page.getByText('‹').click();
    await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('past date oats');
    await page.getByRole('button', { name: /select past date oats/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('50');
    await expect(page.getByText('By weight', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    await expect(page.getByText('Past Date Oats').first()).toBeVisible();
    await expect(page.getByText('190 kcal').first()).toBeVisible();
    await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();
  });

  test('shows a previously uncached food in the diary and recent foods immediately', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'uncached-library-food',
            name: 'Uncached Library Lentils',
            caloriesPer100g: 116,
            proteinPer100g: 9,
            carbsPer100g: 20,
            fatPer100g: 0.4,
            quality: 'high',
            servingSizeG: 100,
            barcode: null,
            source: 'user',
            createdAt: '2026-07-19T00:00:00.000Z',
          },
        ])
      );
    });

    await page.goto('/');
    await page.getByRole('button', { name: /add food from library to breakfast/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('uncached library');
    await page.getByRole('button', { name: /select uncached library lentils/i }).click();
    await expect(page.getByRole('button', { name: 'High food data quality' })).toBeVisible();

    const explanation = new Promise<void>((resolve) => {
      page.once('dialog', async (dialog) => {
        expect(dialog.message()).toContain(
          'High: the food data is the most complete and reliable.'
        );
        await dialog.dismiss();
        resolve();
      });
    });
    await page.getByRole('button', { name: 'High food data quality' }).click();
    await explanation;

    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    await expect(
      page.getByTestId('meal-section-breakfast').getByText('Uncached Library Lentils')
    ).toBeVisible();

    await page.getByRole('button', { name: /add food from library to breakfast/i }).click();
    await expect(page.getByText('Recent and frequent foods', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: /select uncached library lentils/i })
    ).toBeVisible();
  });

  test('shows every stored serving description and resets its quantity to one', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'multiple-source-servings',
            name: 'Multiple Source Servings Chocolate',
            caloriesPer100g: 521,
            proteinPer100g: 7.6,
            carbsPer100g: 56,
            fatPer100g: 30.6,
            quality: 'high',
            servingSizeG: 20,
            servingQuantity: 1,
            servingUnit: 'serving',
            servingDescription: '1 bar mini',
            servingWeightsG: {},
            servingSizes: [
              {
                description: '1 bar mini',
                quantity: 1,
                grams: 20,
                unit: 'serving',
                quality: 'high',
              },
              {
                description: '1 bar regular',
                quantity: 1,
                grams: 45,
                unit: 'serving',
                quality: 'high',
              },
              {
                description: '1 egg medium',
                quantity: 1,
                grams: 35,
                unit: 'serving',
                quality: 'high',
              },
              {
                description: '1 square',
                quantity: 1,
                grams: 8,
                unit: 'serving',
                quality: 'medium',
              },
            ],
            barcode: null,
            source: 'openfoodfacts',
            createdAt: '2026-08-23T00:00:00.000Z',
          },
        ])
      );
    });
    await page.goto('/');

    await page.getByRole('button', { name: /add food from library to breakfast/i }).click();
    await page
      .getByRole('textbox', { name: /search food databases/i })
      .fill('multiple source servings');
    await page.getByRole('button', { name: /select multiple source servings chocolate/i }).click();

    await expect(
      page.getByRole('button', { name: /library food unit 1 bar mini, high/i })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /library food unit 1 bar regular, high/i })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /library food unit 1 egg medium, high/i })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /library food unit 1 square, medium/i })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /library food unit g, by weight/i })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'High food data quality' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('1');

    const detailScroll = page.getByTestId('library-food-detail-scroll');
    await expect(detailScroll).toBeVisible();
    await expect
      .poll(() => detailScroll.evaluate((element) => element.scrollHeight > element.clientHeight))
      .toBe(true);
    await page
      .getByRole('button', { name: /add selected food to diary/i })
      .scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: /add selected food to diary/i })).toBeVisible();

    await page.getByRole('button', { name: /library food unit 1 bar regular, high/i }).click();
    await expect(
      page.getByRole('button', { name: /library food unit 1 bar regular, high, selected/i })
    ).toBeVisible();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('1');
  });
});
