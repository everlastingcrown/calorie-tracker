import { test, expect } from '@playwright/test';

async function longPress(
  page: import('@playwright/test').Page,
  target: import('@playwright/test').Locator
) {
  await target.hover();
  await page.mouse.down();
  await page.waitForTimeout(400);
  await page.mouse.up();
}

async function openFoodSearch(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /add food to diary/i }).click();
}

async function finishOnboardingWithSeedFoods(page: import('@playwright/test').Page) {
  await page.goto('/');
  await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
}

test.describe('Diary food database search', () => {
  test('preselects the configured meal type in the full add flow', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          mealTypeTimeBuckets: [{ startTime: '00:00', endTime: '23:59', mealType: 'dinner' }],
        })
      );
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'automatic-meal-oats',
            name: 'Automatic Meal Oats',
            caloriesPer100g: 370,
            proteinPer100g: 13,
            carbsPer100g: 68,
            fatPer100g: 7,
            servingSizeG: 100,
            servingQuantity: 100,
            servingUnit: 'g',
            servingDescription: '100 g',
            barcode: null,
            source: 'user',
            createdAt: '2026-08-19T00:00:00.000Z',
          },
        ])
      );
    });

    await openFoodSearch(page);
    await page.getByRole('textbox', { name: /search food databases/i }).fill('automatic meal');
    await page.getByRole('button', { name: /select automatic meal oats/i }).click();

    await expect(page.getByRole('button', { name: /^dinner$/i })).toHaveClass(/bg-emerald-500/);
  });

  test('removes the standalone Search tab', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('tab', { name: /search/i })).toHaveCount(0);
  });

  test('opens food search by default from add food', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /add food to diary/i }).click();

    await expect(page.getByText('Food Library')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /search food databases/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /create new food manually/i })).toBeVisible();
  });

  test('shows recent and frequent foods before typing in food search', async ({ page }) => {
    await page.addInitScript(() => {
      const date = new Date().toISOString().slice(0, 10);
      const food = (id: string, name: string) => ({
        id,
        name,
        caloriesPer100g: 120,
        proteinPer100g: 4,
        carbsPer100g: 18,
        fatPer100g: 3,
        servingSizeG: 100,
        barcode: null,
        source: 'user',
        countryCode: 'US',
        createdAt: '2026-01-01T00:00:00.000Z',
      });

      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          food('recent-starter-1', 'Recent Starter One'),
          food('recent-starter-2', 'Recent Starter Two'),
          food('recent-starter-3', 'Recent Starter Three'),
          food('recent-starter-4', 'Recent Starter Four'),
          food('recent-starter-5', 'Recent Starter Five'),
          food('frequent-snack', 'Frequent Snack'),
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'entry-recent-1',
            foodId: 'recent-starter-1',
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: '2026-06-15T09:00:00.000Z',
          },
          {
            id: 'entry-recent-2',
            foodId: 'recent-starter-2',
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: '2026-06-14T09:00:00.000Z',
          },
          {
            id: 'entry-recent-3',
            foodId: 'recent-starter-3',
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: '2026-06-13T09:00:00.000Z',
          },
          {
            id: 'entry-recent-4',
            foodId: 'recent-starter-4',
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: '2026-06-12T09:00:00.000Z',
          },
          {
            id: 'entry-recent-5',
            foodId: 'recent-starter-5',
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: '2026-06-11T09:00:00.000Z',
          },
          ...[1, 2, 3, 4].map((index) => ({
            id: `entry-frequent-${index}`,
            foodId: 'frequent-snack',
            date,
            mealType: 'snack',
            quantityG: 100,
            createdAt: `2026-05-0${index}T09:00:00.000Z`,
          })),
        ])
      );
    });

    await openFoodSearch(page);

    const sectionHeading = page.getByText('Recent and frequent foods', { exact: true });
    await expect(sectionHeading).toBeVisible();
    await expect(page.getByRole('button', { name: /select recent starter one/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /select frequent snack/i })).toBeVisible();

    const recentBox = await page
      .getByRole('button', { name: /select recent starter one/i })
      .boundingBox();
    const frequentBox = await page
      .getByRole('button', { name: /select frequent snack/i })
      .boundingBox();
    expect(recentBox?.y).toBeLessThan(frequentBox?.y ?? 0);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('frequent snack');
    await expect(sectionHeading).toHaveCount(0);
    await searchInput.fill('');

    await page.getByRole('button', { name: /select recent starter one/i }).click();
    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    await expect(page.getByText('Recent Starter One').first()).toBeVisible();
  });

  test('keeps manual food modal controls reachable on compact screens', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    await page.goto('/');

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();

    await expect(page.getByText('Add Food', { exact: true })).toBeVisible();

    const addToDiaryButton = page.getByRole('button', { name: /add to diary/i }).last();
    await addToDiaryButton.scrollIntoViewIfNeeded();
    await expect(addToDiaryButton).toBeVisible();
    await expect(page.getByText('Cancel').last()).toBeVisible();
  });

  test('removes a recent food suggestion without deleting the saved food', async ({ page }) => {
    await page.addInitScript(() => {
      const date = new Date().toISOString().slice(0, 10);
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'recent-dismissable',
            name: 'Recent Dismissable Oats',
            caloriesPer100g: 120,
            proteinPer100g: 4,
            carbsPer100g: 18,
            fatPer100g: 3,
            servingSizeG: 100,
            barcode: null,
            source: 'user',
            countryCode: 'US',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'entry-recent-dismissable',
            foodId: 'recent-dismissable',
            date,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: '2026-06-15T09:00:00.000Z',
          },
        ])
      );
    });

    await openFoodSearch(page);

    await expect(
      page.getByRole('button', { name: /select recent dismissable oats/i })
    ).toBeVisible();
    await page
      .getByRole('button', { name: /remove recent dismissable oats from recent foods/i })
      .click();

    await expect(page.getByRole('button', { name: /select recent dismissable oats/i })).toHaveCount(
      0
    );
    expect(
      await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem('calorie-tracker:hiddenRecentFoodIds') ?? '[]')
      )
    ).toEqual(['recent-dismissable']);
    expect(
      await page.evaluate(() =>
        JSON.parse(window.localStorage.getItem('calorie-tracker:foods') ?? '[]').map(
          (food: { id: string }) => food.id
        )
      )
    ).toContain('recent-dismissable');

    await page.reload();
    await openFoodSearch(page);

    await expect(page.getByRole('button', { name: /select recent dismissable oats/i })).toHaveCount(
      0
    );
  });

  test('toggles source information for seeded library foods on long press', async ({ page }) => {
    await finishOnboardingWithSeedFoods(page);
    await openFoodSearch(page);

    await page.getByRole('textbox', { name: /search food databases/i }).fill('banana cavendish');

    await expect(page.getByText('Generic foods', { exact: true })).toBeVisible();
    const bananaResult = page.getByRole('button', {
      name: /select banana, cavendish, peeled, raw/i,
    });
    await expect(bananaResult).toBeVisible();
    await longPress(page, bananaResult);
    await expect(
      page.getByText('Source: Australian Food Composition Database (AU, CC BY 4.0)')
    ).toBeVisible();

    await longPress(page, bananaResult);
    await expect(
      page.getByText('Source: Australian Food Composition Database (AU, CC BY 4.0)')
    ).toHaveCount(0);
  });

  test('shows recent matching foods before other search result categories', async ({ page }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const recentDate = new Date().toISOString().slice(0, 10);
      const recentCreatedAt = new Date().toISOString();
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'recent-oats',
            name: 'Paperclip Oats Recent',
            caloriesPer100g: 180,
            proteinPer100g: 6,
            carbsPer100g: 31,
            fatPer100g: 3,
            servingSizeG: 100,
            barcode: null,
            source: 'user',
            countryCode: 'US',
            createdAt,
          },
          {
            id: 'generic-oats',
            name: 'Paperclip Oats Generic',
            caloriesPer100g: 170,
            proteinPer100g: 5,
            carbsPer100g: 30,
            fatPer100g: 2,
            servingSizeG: 100,
            barcode: null,
            source: 'usda',
            countryCode: 'US',
            createdAt,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'entry-recent-oats',
            foodId: 'recent-oats',
            date: recentDate,
            mealType: 'breakfast',
            quantityG: 100,
            createdAt: recentCreatedAt,
          },
        ])
      );
    });

    await openFoodSearch(page);

    await page.getByRole('textbox', { name: /search food databases/i }).fill('paperclip oats');

    const recentHeading = page.getByText('Recently used', { exact: true });
    const genericHeading = page.getByText('Generic foods', { exact: true });
    await expect(recentHeading).toBeVisible();
    await expect(genericHeading).toBeVisible();
    await expect(page.getByRole('button', { name: /select paperclip oats recent/i })).toBeVisible();
    await expect(
      page.getByRole('button', { name: /select paperclip oats generic/i })
    ).toBeVisible();

    const recentBox = await recentHeading.boundingBox();
    const genericBox = await genericHeading.boundingBox();
    expect(recentBox?.y).toBeLessThan(genericBox?.y ?? 0);
  });

  test('quick adds the serving and quantity shown in the search result', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'quick-add-oats',
            name: 'Quick Add Oats',
            caloriesPer100g: 380,
            proteinPer100g: 13,
            carbsPer100g: 68,
            fatPer100g: 7,
            servingSizeG: 80,
            servingQuantity: 1,
            servingUnit: 'cup',
            servingDescription: '1 cup',
            servingWeightsG: { cup: 80 },
            barcode: null,
            source: 'user',
            countryCode: 'US',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
    });

    await openFoodSearch(page);
    await page.getByRole('textbox', { name: /search food databases/i }).fill('quick add oats');

    await expect(page.getByText(/1 cup · high/i)).toBeVisible();
    const quickAddButton = page.getByRole('button', {
      name: /quick add quick add oats, 1 cup/i,
    });
    const quickAddVisual = page.getByTestId('food-search-row-action-visual-quick-add-oats');
    const [touchTarget, visualButton] = await Promise.all([
      quickAddButton.boundingBox(),
      quickAddVisual.boundingBox(),
    ]);

    expect(touchTarget?.width).toBeGreaterThanOrEqual(44);
    expect(touchTarget?.height).toBeGreaterThanOrEqual(44);
    expect(visualButton?.width).toBeLessThan(touchTarget?.width ?? 0);
    expect(visualButton?.height).toBeLessThan(touchTarget?.height ?? 0);
    expect(visualButton?.width).toBeLessThanOrEqual(64);
    expect(visualButton?.height).toBeLessThanOrEqual(28);

    await quickAddButton.click();

    await expect(page.getByRole('button', { name: /edit quick add oats diary/i })).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const entries = JSON.parse(
            window.localStorage.getItem('calorie-tracker:diary-entries') ?? '[]'
          );
          return entries.find((entry: { foodId: string }) => entry.foodId === 'quick-add-oats');
        })
      )
      .toMatchObject({
        quantityG: 80,
        servingQuantity: 1,
        servingUnit: 'cup',
      });
  });

  test('derives quick add from a real selectable serving when the description is stale', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'source-serving-yogurt',
            name: 'Source Serving Yogurt',
            caloriesPer100g: 100,
            proteinPer100g: 5,
            carbsPer100g: 12,
            fatPer100g: 3,
            servingSizeG: 99,
            servingQuantity: 1,
            servingUnit: 'serving',
            servingDescription: 'a stale serving',
            servingSizes: [
              {
                grams: 150,
                quantity: 2,
                unit: 'bowl',
                description: '2 small bowls',
                quality: 'high',
              },
              {
                grams: 99,
                quantity: 1,
                unit: 'serving',
                description: 'a stale serving',
                quality: 'high',
              },
            ],
            barcode: null,
            source: 'usda',
            countryCode: 'US',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
    });

    await openFoodSearch(page);
    await page
      .getByRole('textbox', { name: /search food databases/i })
      .fill('source serving yogurt');

    await expect(
      page.getByText(/150 kcal · 2 small bowls · high · 100 kcal \/ 100g/i)
    ).toBeVisible();
    await expect(page.getByText(/a stale serving/i)).toHaveCount(0);

    await page.getByRole('button', { name: /select source serving yogurt/i }).click();
    await expect(page.getByText(/150 kcal · 2 small bowls · high · 100 kcal \/ 100g/i)).toHaveCount(
      0
    );
    await expect(
      page.getByRole('button', { name: /library food unit 2 small bowls, high, selected/i })
    ).toBeVisible();
    const quantityInput = page.getByRole('textbox', { name: /library food quantity/i });
    const liveSummary = page.getByTestId('library-food-serving-nutrition');
    await expect(quantityInput).toHaveValue('2');
    await expect(liveSummary).toContainText('Your entry');
    await expect(liveSummary).toContainText('150 kcal');
    await expect(liveSummary).toContainText('P 7.5g · C 18g · F 4.5g');

    await quantityInput.fill('1');
    await expect(liveSummary).toContainText('75 kcal');
    await expect(liveSummary).toContainText('P 3.8g · C 9g · F 2.3g');

    await page.getByText('‹ Back', { exact: true }).click();
    await page
      .getByRole('button', { name: /quick add source serving yogurt, 2 small bowls/i })
      .click();

    await expect
      .poll(() =>
        page.evaluate(() => {
          const entries = JSON.parse(
            window.localStorage.getItem('calorie-tracker:diary-entries') ?? '[]'
          );
          return entries.find(
            (entry: { foodId: string }) => entry.foodId === 'source-serving-yogurt'
          );
        })
      )
      .toMatchObject({
        quantityG: 150,
        servingQuantity: 2,
        servingUnit: 'serving',
      });
  });

  test('clears the add food search box', async ({ page }) => {
    await finishOnboardingWithSeedFoods(page);
    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('banana cavendish');
    await expect(page.getByText('Banana, cavendish, peeled, raw', { exact: true })).toBeVisible();

    await page.getByRole('button', { name: /clear food search/i }).click();

    await expect(searchInput).toHaveValue('');
    await expect(page.getByRole('button', { name: /clear food search/i })).toHaveCount(0);
    await expect(page.getByText('Banana, cavendish, peeled, raw', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /search online food databases/i })).toHaveCount(
      0
    );
  });

  test('surfaces a USDA food added by the expanded bundled release', async ({ page }) => {
    await finishOnboardingWithSeedFoods(page);
    await openFoodSearch(page);

    await page.getByRole('textbox', { name: /search food databases/i }).fill('alaska pollock');

    await expect(page.getByText('Generic foods', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /select alaska pollock, raw/i })).toBeVisible();
  });

  test('keeps seeded search results visible after pressing Enter', async ({ page }) => {
    await finishOnboardingWithSeedFoods(page);
    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('banana cavendish');
    await searchInput.press('Enter');

    await expect(page.getByText('Generic foods', { exact: true })).toBeVisible();
    await expect(page.getByText('Banana, cavendish, peeled, raw', { exact: true })).toBeVisible();
    await expect(page.getByText('No foods found')).toHaveCount(0);
  });

  test('dismisses focused food inputs during the search result add flow', async ({ page }) => {
    await finishOnboardingWithSeedFoods(page);
    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('banana cavendish');
    await expect(searchInput).toBeFocused();
    await page.getByRole('button', { name: /select banana, cavendish, peeled, raw/i }).click();

    await expect(page.getByRole('textbox', { name: /search food databases/i })).toHaveCount(0);
    await expect
      .poll(
        () =>
          page.evaluate(
            () => document.activeElement?.getAttribute('aria-label') !== 'Search food databases'
          ),
        { message: 'search input should not keep focus after selecting food' }
      )
      .toBe(true);

    const quantityInput = page.getByRole('textbox', { name: /library food quantity/i });
    await quantityInput.focus();
    await expect(quantityInput).toBeFocused();
    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    await expect(page.getByText('Banana, cavendish, peeled, raw').first()).toBeVisible();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveCount(0);
    await expect
      .poll(
        () =>
          page.evaluate(
            () => document.activeElement?.getAttribute('aria-label') !== 'Library food quantity'
          ),
        { message: 'quantity input should not keep focus after adding food' }
      )
      .toBe(true);
  });

  test('restores the last selected source serving and quantity for a food', async ({ page }) => {
    await page.addInitScript(() => {
      const today = new Date().toISOString().slice(0, 10);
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
            id: 'remembered-serving-snack',
            name: 'Remembered Serving Snack',
            caloriesPer100g: 200,
            proteinPer100g: 4,
            carbsPer100g: 30,
            fatPer100g: 6,
            servingSizeG: 50,
            servingQuantity: 1,
            servingUnit: 'serving',
            servingDescription: 'large bar',
            servingSizes: [
              {
                description: 'large bar',
                grams: 50,
                quantity: 1,
                unit: 'serving',
                quality: 'high',
              },
              {
                description: 'small bar',
                grams: 30,
                quantity: 1,
                unit: 'serving',
                quality: 'medium',
              },
            ],
            barcode: null,
            source: 'usda',
            countryCode: 'US',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:diary-entries',
        JSON.stringify([
          {
            id: 'previous-serving-snack',
            foodId: 'remembered-serving-snack',
            date: today,
            mealType: 'breakfast',
            quantityG: 60,
            servingQuantity: 2,
            servingUnit: 'serving',
            createdAt: '2026-07-16T08:00:00.000Z',
          },
        ])
      );
    });

    await openFoodSearch(page);
    await page.getByRole('textbox', { name: /search food databases/i }).fill('remembered serving');
    await page.getByRole('button', { name: /select remembered serving snack/i }).click();

    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('2');
    await expect(page.getByRole('button', { name: /library food unit small bar/i })).toHaveClass(
      /bg-emerald-500/
    );

    await page.getByRole('button', { name: /library food unit large bar/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('1');
    await page.getByRole('textbox', { name: /library food quantity/i }).fill('3');

    await page.getByRole('button', { name: /library food unit small bar/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('2');

    await page.getByRole('button', { name: /library food unit large bar/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('3');

    await page.getByText('‹ Back').click();
    await page.getByRole('button', { name: /select remembered serving snack/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('2');
    await page.getByRole('button', { name: /library food unit large bar/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('1');

    await page.getByRole('button', { name: /library food unit small bar/i }).click();

    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    const breakfastSection = page.getByTestId('meal-section-breakfast');
    await expect(breakfastSection.getByText('Remembered Serving Snack')).toHaveCount(2);
    await expect(breakfastSection.getByText('120 kcal').last()).toBeVisible();
  });

  test('shows brand names for branded food search results only', async ({ page }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'branded-cereal',
            name: 'Test Cereal',
            caloriesPer100g: 100,
            proteinPer100g: 3,
            carbsPer100g: 21,
            fatPer100g: 1,
            servingSizeG: 100,
            barcode: null,
            source: 'branded_database',
            countryCode: 'US',
            brandName: 'Acme Foods',
            createdAt,
          },
          {
            id: 'generic-cereal',
            name: 'Generic Test Cereal',
            caloriesPer100g: 95,
            proteinPer100g: 3,
            carbsPer100g: 19,
            fatPer100g: 1,
            servingSizeG: 100,
            barcode: null,
            source: 'usda',
            countryCode: 'US',
            brandName: 'Hidden Generic Brand',
            createdAt,
          },
        ])
      );
    });

    await openFoodSearch(page);

    await page.getByRole('textbox', { name: /search food databases/i }).fill('test cereal');

    await expect(page.getByText('Branded foods', { exact: true })).toBeVisible();
    await expect(page.getByText('Branded foods', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /select test cereal/i })).toBeVisible();
    await expect(page.getByText('Acme Foods', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /select generic test cereal/i })).toBeVisible();
    await expect(page.getByText('Hidden Generic Brand')).toHaveCount(0);
  });

  test('limits and expands generic and branded search categories independently', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      const makeFood = (index: number, branded: boolean) => ({
        id: `${branded ? 'branded' : 'generic'}-paperclip-snack-${index}`,
        name: `${branded ? 'Branded' : 'Generic'} Paperclip Snack ${index}`,
        caloriesPer100g: 100 + index,
        proteinPer100g: 3,
        carbsPer100g: 20,
        fatPer100g: 2,
        servingSizeG: 100,
        barcode: null,
        source: branded ? 'branded_database' : 'usda',
        countryCode: 'US',
        brandName: branded ? 'Paperclip Foods' : null,
        createdAt,
      });
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          ...Array.from({ length: 6 }, (_, index) => makeFood(index + 1, false)),
          ...Array.from({ length: 6 }, (_, index) => makeFood(index + 1, true)),
        ])
      );
    });

    await openFoodSearch(page);
    await page.getByRole('textbox', { name: /search food databases/i }).fill('paperclip snack');

    const showMoreGeneric = page.getByRole('button', { name: 'Show more Generic foods' });
    const showMoreBranded = page.getByRole('button', { name: 'Show more Branded foods' });
    await expect(showMoreGeneric).toBeVisible();
    await expect(showMoreBranded).toBeVisible();
    await expect(page.getByText('Generic Paperclip Snack 6', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Branded Paperclip Snack 6', { exact: true })).toHaveCount(0);

    await showMoreGeneric.click();

    await expect(page.getByText('Generic Paperclip Snack 6', { exact: true })).toBeVisible();
    await expect(page.getByText('Branded Paperclip Snack 6', { exact: true })).toHaveCount(0);
    await expect(showMoreBranded).toBeVisible();
  });

  test('keeps more food results visible in a compact add food search viewport', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 520 });
    await finishOnboardingWithSeedFoods(page);
    await openFoodSearch(page);

    await page.getByRole('textbox', { name: /search food databases/i }).fill('apple');

    await expect(page.getByTestId('food-library-filter-toggle')).toBeVisible();
    await expect(page.getByTestId('food-library-filter-strip')).toHaveCount(0);

    await expect(page.getByText('Generic foods', { exact: true })).toBeVisible();
    await expect(
      page.getByRole('button', { name: /select apples, fuji, with skin/i })
    ).toBeInViewport();
    await expect(
      page.getByRole('button', { name: /select apples, gala, with skin/i })
    ).toBeInViewport();
    await expect(
      page.getByRole('button', { name: /select apples, granny smith, with skin/i })
    ).toBeInViewport();
    const honeycrispResult = page.getByRole('button', {
      name: /select apples, honeycrisp, with skin/i,
    });
    await honeycrispResult.scrollIntoViewIfNeeded();
    await expect(honeycrispResult).toBeInViewport();
  });

  test('shows near-matching local food names separately', async ({ page }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'local-banana',
            name: 'Banana',
            caloriesPer100g: 89,
            proteinPer100g: 1.1,
            carbsPer100g: 23,
            fatPer100g: 0.3,
            servingSizeG: 100,
            barcode: null,
            source: 'user',
            quality: 'high',
            createdAt,
          },
          {
            id: 'usda-banana-raw',
            name: 'Banana - Raw',
            caloriesPer100g: 90,
            proteinPer100g: 1.1,
            carbsPer100g: 23,
            fatPer100g: 0.3,
            servingSizeG: 118,
            barcode: null,
            source: 'usda',
            quality: 'high',
            createdAt,
          },
        ])
      );
    });

    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('banana');

    const bananaResult = page.getByRole('button', { name: /select banana$/i });
    await expect(bananaResult).toHaveCount(1);
    const qualityIndicator = bananaResult.getByRole('button', {
      name: 'High food data quality',
    });
    await expect(qualityIndicator).toBeVisible();
    await expect(qualityIndicator).toHaveText('H');
    await expect(page.getByRole('button', { name: /select banana - raw/i })).toHaveCount(1);
  });

  test('never exposes or calls online food search', async ({ page }) => {
    let onlineFoodRequests = 0;
    await page.route('https://world.openfoodfacts.org/**', (route) => {
      onlineFoodRequests += 1;
      return route.abort();
    });

    await openFoodSearch(page);
    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('zzzzzz-no-local-food-191');
    await searchInput.press('Enter');

    await expect(page.getByRole('button', { name: /search online food databases/i })).toHaveCount(
      0
    );
    await expect(page.getByRole('button', { name: /show open food facts foods/i })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /show foods from all countries/i })).toHaveCount(
      0
    );
    await expect(page.getByText('No foods found')).toBeVisible();
    expect(onlineFoodRequests).toBe(0);
  });

  test('closes the scanner opened from the food library and returns to search', async ({
    page,
  }) => {
    await page.goto('/');
    await openFoodSearch(page);
    await page.getByRole('button', { name: /scan product barcode/i }).click();
    await expect(page.getByTestId('barcode-scanner-screen')).toBeVisible();
    await page.getByRole('button', { name: 'Close barcode scanner' }).click();
    await expect(page.getByTestId('barcode-scanner-screen')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /scan product barcode/i })).toBeVisible();
  });

  test('looks up a barcode from an installed local food', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'local-barcode-cereal',
            name: 'Local Barcode Cereal',
            caloriesPer100g: 120,
            proteinPer100g: 4,
            carbsPer100g: 20,
            fatPer100g: 2,
            servingSizeG: 50,
            barcode: '737628064502',
            source: 'user',
            createdAt: '2026-01-01T00:00:00.000Z',
          },
        ])
      );
    });

    await openFoodSearch(page);
    await page.getByRole('button', { name: /scan product barcode/i }).click();
    await page.getByRole('textbox', { name: /manual barcode number/i }).fill('737628064502');
    await page.getByRole('button', { name: /search scanned barcode/i }).click();

    await expect(page.getByText('Local Barcode Cereal', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /add selected food to diary/i })).toBeVisible();
  });

  test('directs barcode scans to install a branded database when none is installed', async ({
    page,
  }) => {
    await openFoodSearch(page);
    await page.getByRole('button', { name: /scan product barcode/i }).click();

    const barcodeInput = page.getByRole('textbox', { name: /manual barcode number/i });
    await barcodeInput.fill('0000123456789');
    await page.getByRole('button', { name: /search scanned barcode/i }).click();

    await expect(page.getByTestId('barcode-error-popup')).toBeVisible();
    await expect(page.getByText('Install a branded database', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /install branded database/i })).toBeVisible();
    await expect(barcodeInput).toHaveValue('0000123456789');

    await page.getByRole('button', { name: /close barcode error/i }).click();
    await expect(page.getByTestId('barcode-error-popup')).toHaveCount(0);
    await expect(page.getByTestId('barcode-scanner-screen')).toBeVisible();
    await expect(barcodeInput).toHaveValue('0000123456789');

    await page.getByRole('button', { name: /search scanned barcode/i }).click();
    await page.getByRole('button', { name: /install branded database/i }).click();

    await expect(page.getByTestId('data-sources-screen')).toBeVisible();
    await expect(page.getByText('Branded food databases', { exact: true })).toBeVisible();
  });

  for (const theme of ['light', 'dark']) {
    test(`shows invalid scan input as a dismissible popup in ${theme} theme`, async ({ page }) => {
      if (theme === 'dark') {
        await page.goto('/settings/display');
        await page.getByRole('button', { name: /use dark theme/i }).click();
      }
      await openFoodSearch(page);
      await page.getByRole('button', { name: /scan product barcode/i }).click();
      await page.getByRole('button', { name: /search scanned barcode/i }).click();

      await expect(page.getByTestId('barcode-error-popup')).toBeVisible();
      await expect(page.getByText('Barcode scan failed', { exact: true })).toBeVisible();
      await expect(page.getByText(/enter a barcode number, then try again/i)).toBeVisible();

      await page.getByRole('button', { name: /close barcode error/i }).click();
      await expect(page.getByTestId('barcode-error-popup')).toHaveCount(0);
      await expect(page.getByTestId('barcode-scanner-screen')).toBeVisible();
      await page.getByRole('button', { name: /search scanned barcode/i }).click();
      await expect(page.getByText(/enter a barcode number, then try again/i)).toBeVisible();
      await page.getByRole('button', { name: /close barcode error/i }).click();
    });
  }

  test('offers manual search when installed branded databases do not contain a barcode', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:installed-food-databases',
        JSON.stringify([
          {
            id: 'off-au',
            countryCode: 'AU',
            countryName: 'Australia',
            source: 'Open Food Facts',
            version: '2026-09-01',
            foodCount: 100,
            installedAt: '2026-09-01T00:00:00.000Z',
          },
        ])
      );
    });

    await openFoodSearch(page);
    await page.getByRole('button', { name: /scan product barcode/i }).click();
    await page.getByRole('textbox', { name: /manual barcode number/i }).fill('0000123456789');
    await page.getByRole('button', { name: /search scanned barcode/i }).click();

    await expect(page.getByTestId('barcode-error-popup')).toBeVisible();
    await expect(page.getByText('Barcode not found', { exact: true })).toBeVisible();
    await expect(
      page.getByText(/wasn't found in any of your installed branded databases/i)
    ).toBeVisible();

    await page.getByRole('button', { name: /close barcode error/i }).click();
    await expect(page.getByTestId('barcode-error-popup')).toHaveCount(0);
    await expect(page.getByTestId('barcode-scanner-screen')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /manual barcode number/i })).toHaveValue(
      '0000123456789'
    );
    await page.getByRole('button', { name: /search scanned barcode/i }).click();
    await page.getByRole('button', { name: /search foods manually/i }).click();
    await expect(page.getByRole('textbox', { name: /search food databases/i })).toBeVisible();
  });
});
