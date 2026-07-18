import { test, expect } from '@playwright/test';

async function openFoodSearch(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /add food to diary/i }).click();
}

async function finishOnboardingWithSeedFoods(page: import('@playwright/test').Page) {
  await page.goto('/');
  await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
}

test.describe('Diary food database search', () => {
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

  test('searches seeded library foods from add food', async ({ page }) => {
    await finishOnboardingWithSeedFoods(page);
    await openFoodSearch(page);

    await page.getByRole('textbox', { name: /search food databases/i }).fill('banana cavendish');

    await expect(page.getByText('Generic foods', { exact: true })).toBeVisible();
    const bananaResult = page.getByRole('button', {
      name: /select banana, cavendish, peeled, raw/i,
    });
    await expect(bananaResult).toBeVisible();
    await bananaResult.focus();
    await expect(
      page.getByText('Source: Australian Food Composition Database (AU, CC BY 4.0)')
    ).toBeVisible();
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

  test('keeps seeded search results visible after pressing Enter', async ({ page }) => {
    await page.route('https://world.openfoodfacts.org/cgi/search.pl?*', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ products: [] }),
      })
    );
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

  test('filters food library results by category and source and sorts them', async ({ page }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'bundled-chicken',
            name: 'Paperclip Chicken breast',
            caloriesPer100g: 300,
            proteinPer100g: 31,
            carbsPer100g: 0,
            fatPer100g: 4,
            servingSizeG: 100,
            barcode: null,
            source: 'usda',
            countryCode: 'US',
            createdAt,
          },
          {
            id: 'open-food-facts-chicken',
            name: 'Paperclip Chicken sandwich',
            caloriesPer100g: 200,
            proteinPer100g: 18,
            carbsPer100g: 20,
            fatPer100g: 7,
            servingSizeG: 100,
            barcode: null,
            source: 'openfoodfacts',
            countryCode: 'US',
            createdAt,
          },
          {
            id: 'bundled-chicken-thigh',
            name: 'Paperclip Chicken thigh',
            caloriesPer100g: 200,
            proteinPer100g: 26,
            carbsPer100g: 0,
            fatPer100g: 10,
            servingSizeG: 100,
            barcode: null,
            source: 'usda',
            countryCode: 'US',
            createdAt,
          },
          {
            id: 'bundled-apple',
            name: 'Apple slices',
            caloriesPer100g: 52,
            proteinPer100g: 0,
            carbsPer100g: 14,
            fatPer100g: 0,
            servingSizeG: 100,
            barcode: null,
            source: 'ausnut',
            countryCode: 'AU',
            createdAt,
          },
        ])
      );
    });

    await openFoodSearch(page);

    await expect(page.getByTestId('food-library-filter-toggle')).toHaveText('Options');
    await expect(page.getByRole('button', { name: /filter by meat/i })).toHaveCount(0);
    await page.getByRole('button', { name: /show food search options/i }).click();

    const allFilterBox = await page.getByRole('button', { name: /show all foods/i }).boundingBox();
    const meatFilterBox = await page.getByRole('button', { name: /filter by meat/i }).boundingBox();
    if (!allFilterBox || !meatFilterBox) {
      throw new Error('Expected food library filter buttons to be visible');
    }
    expect(allFilterBox.x).toBeLessThan(meatFilterBox.x);

    await page.getByRole('textbox', { name: /search food databases/i }).fill('paperclip chicken');
    await page.getByRole('button', { name: /filter by meat/i }).click();
    await page.getByRole('button', { name: /show open food facts foods/i }).click();

    await expect(
      page.getByRole('button', { name: /select paperclip chicken sandwich/i })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /select paperclip chicken breast/i })
    ).toHaveCount(0);
    await expect(page.getByTestId('food-library-filter-toggle')).toHaveText('Options (2)');
    await expect(page.getByRole('button', { name: /clear open food facts filter/i })).toBeVisible();

    await page.getByRole('button', { name: /clear open food facts filter/i }).click();
    await page.getByRole('button', { name: /sort food library by best match/i }).click();
    await page.getByRole('button', { name: /sort by calories/i }).click();

    const chickenResults = page.getByRole('button', { name: /select paperclip chicken/i });
    await expect(chickenResults.nth(0)).toHaveAccessibleName(/select paperclip chicken thigh/i);
    await expect(chickenResults.nth(1)).toHaveAccessibleName(/select paperclip chicken breast/i);

    await page.getByRole('button', { name: /clear meat filter/i }).click();
    await expect(page.getByRole('button', { name: /filter by meat/i })).toBeVisible();

    await page.getByRole('button', { name: /close food library/i }).click();
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await expect(page.getByTestId('food-library-filter-toggle')).toHaveText('Options');
    await expect(page.getByRole('button', { name: /filter by meat/i })).toHaveCount(0);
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

  test('keeps active food library filter labels from taking over the modal', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 520 });
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'open-food-facts-chicken',
            name: 'Paperclip Chicken sandwich',
            caloriesPer100g: 200,
            proteinPer100g: 18,
            carbsPer100g: 20,
            fatPer100g: 7,
            servingSizeG: 100,
            barcode: null,
            source: 'openfoodfacts',
            countryCode: 'US',
            createdAt,
          },
        ])
      );
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          units: 'imperial',
          measurementSystem: 'metric',
          theme: 'system',
          countryCode: 'US',
        })
      );
    });
    await openFoodSearch(page);

    await page.getByRole('textbox', { name: /search food databases/i }).fill('paperclip chicken');
    await page.getByRole('button', { name: /show food search options/i }).click();
    await page.getByRole('button', { name: /filter by meat/i }).click();
    await page.getByRole('button', { name: /show open food facts foods/i }).click();
    await page.getByRole('button', { name: /show US foods only/i }).click();
    await page.getByRole('button', { name: /sort food library by best match/i }).click();
    await page.getByRole('button', { name: /sort by name/i }).click();

    const activeFilterStripBox = await page
      .getByTestId('food-library-active-filter-strip')
      .boundingBox();
    expect(activeFilterStripBox?.height).toBeLessThanOrEqual(40);
    await expect(
      page.getByRole('button', { name: /select paperclip chicken sandwich/i })
    ).toBeInViewport();
  });

  test('waits for explicit action before searching online food databases', async ({ page }) => {
    let usdaSearchRequests = 0;
    let openFoodFactsSearchRequests = 0;
    await page.route('https://api.nal.usda.gov/fdc/v1/foods/search?*', (route) => {
      usdaSearchRequests += 1;
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ foods: [] }),
      });
    });
    await page.route('https://world.openfoodfacts.org/cgi/search.pl?*', (route) => {
      openFoodFactsSearchRequests += 1;
      return route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ products: [] }),
      });
    });

    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('test pear slices');
    await searchInput.press('Enter');
    await page.waitForTimeout(600);
    expect(usdaSearchRequests).toBe(0);
    expect(openFoodFactsSearchRequests).toBe(0);

    await expect(page.getByRole('button', { name: /search online food databases/i })).toHaveCount(
      0
    );
    await expect(page.getByText('Searching food databases…')).toHaveCount(0);
    await expect(page.getByText('No foods found')).toBeVisible();
    await expect(page.getByText('Try a different search term.')).toBeVisible();

    await page.getByRole('button', { name: /show food search options/i }).click();
    await expect(page.getByText('Local results appear first.')).toBeVisible();
    await expect(page.getByRole('button', { name: /search online food databases/i })).toBeVisible();
    await page.getByRole('button', { name: /search online food databases/i }).click();

    await expect(page.getByText('No foods found')).toBeVisible();
    await expect(page.getByText('Try a different search term.')).toBeVisible();
    expect(usdaSearchRequests).toBe(0);
    expect(openFoodFactsSearchRequests).toBeGreaterThan(0);
  });

  test('shows rate limit guidance with retry for online food database searches', async ({
    page,
  }) => {
    await page.route('https://world.openfoodfacts.org/cgi/search.pl?*', (route) =>
      route.fulfill({
        status: 429,
        contentType: 'application/json',
        body: JSON.stringify({}),
      })
    );

    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('rate limited cereal');
    await page.getByRole('button', { name: /show food search options/i }).click();
    await page.getByRole('button', { name: /search online food databases/i }).click();

    await expect(page.getByText('Food search needs a retry')).toBeVisible();
    await expect(
      page.getByText(
        'Open Food Facts rate limit reached. Please wait a moment before searching again.'
      )
    ).toHaveCount(2);
    await expect(page.getByRole('button', { name: /retry food database search/i })).toBeVisible();
    await expect(page.getByText('No foods found')).toHaveCount(0);
  });

  test('imports an Open Food Facts result and logs it to the diary', async ({ page }) => {
    await page.route('https://api.nal.usda.gov/fdc/v1/foods/search?*', (route) => route.abort());
    await page.route('https://world.openfoodfacts.org/cgi/search.pl?*', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          products: [
            {
              code: '12345',
              product_name: 'Test Pear Slices',
              serving_quantity: 120,
              serving_size: '120 g',
              nutriments: {
                'energy-kcal_100g': 57,
                proteins_100g: 0.4,
                carbohydrates_100g: 15,
                fat_100g: 0.1,
              },
            },
          ],
        }),
      })
    );

    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('test pear slices');
    await page.getByRole('button', { name: /show food search options/i }).click();
    await page.getByRole('button', { name: /search online food databases/i }).click();

    await expect(page.getByText('Branded foods', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /select test pear slices/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('1');
    await expect(page.getByRole('button', { name: /library food unit 120 g/i })).toBeVisible();
    await page.getByRole('button', { name: /library food unit g/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('120');
    await page.getByRole('button', { name: /add selected food to diary/i }).click();

    await expect(page.getByText('Test Pear Slices').first()).toBeVisible();
    await expect(page.getByText('68 kcal').first()).toBeVisible();
  });

  test('searches product database by barcode from food search', async ({ page }) => {
    await page.route(
      'https://world.openfoodfacts.org/api/v2/product/737628064502.json?*',
      (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            status: 1,
            code: '737628064502',
            product: {
              code: '737628064502',
              product_name: 'Barcode Test Cereal',
              serving_quantity: 50,
              serving_size: '50 g',
              nutriments: {
                'energy-kcal_100g': 120,
                proteins_100g: 4,
                carbohydrates_100g: 20,
                fat_100g: 2,
              },
            },
          }),
        })
    );

    await openFoodSearch(page);

    await page.getByRole('button', { name: /scan product barcode/i }).click();
    await expect(page.getByText('Scan barcode')).toBeVisible();
    await expect(page.getByText('Camera barcode scanning is not supported on web')).toBeVisible();

    await page.getByRole('textbox', { name: /manual barcode number/i }).fill('737628064502');
    await page.getByRole('button', { name: /search scanned barcode/i }).click();

    await expect(page.getByText('Branded foods', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /select barcode test cereal/i })).toBeVisible();
  });

  test('reveals an Open Food Facts contribution link from the result row', async ({ page }) => {
    await page.route('https://world.openfoodfacts.org/cgi/search.pl?*', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          products: [
            {
              code: '737628064502',
              product_name: 'OFF Test Cereal',
              serving_quantity: 100,
              serving_size: '100 g',
              nutriments: { 'energy-kcal_100g': 90 },
            },
          ],
        }),
      })
    );

    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('off test cereal');
    await page.getByRole('button', { name: /show food search options/i }).click();
    await page.getByRole('button', { name: /search online food databases/i }).click();
    const result = page.getByRole('button', { name: /select OFF Test Cereal/i });
    await expect(result).toBeVisible();
    await expect(
      page.getByRole('link', { name: /open off test cereal on open food facts/i })
    ).toHaveCount(0);

    await result.focus();

    const sourceLink = page.getByRole('link', {
      name: /open off test cereal on open food facts/i,
    });
    await expect(sourceLink).toBeVisible();
  });

  test('shows same food results separately without merged sources', async ({ page }) => {
    await page.addInitScript(() => {
      const createdAt = '2026-01-01T00:00:00.000Z';
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'local-merged-cereal',
            name: 'Merged Test Cereal',
            caloriesPer100g: 90,
            proteinPer100g: 2,
            carbsPer100g: 18,
            fatPer100g: 1,
            servingSizeG: 100,
            barcode: null,
            source: 'usda',
            countryCode: 'US',
            createdAt,
          },
        ])
      );
    });
    await page.route('https://world.openfoodfacts.org/cgi/search.pl?*', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          products: [
            {
              code: '737628064502',
              product_name: 'Merged Test Cereal',
              serving_quantity: 100,
              serving_size: '100 g',
              countries_tags: ['en:united-states'],
              nutriments: {
                'energy-kcal_100g': 90,
                proteins_100g: 2,
                carbohydrates_100g: 18,
                fat_100g: 1,
              },
            },
          ],
        }),
      })
    );

    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('merged test cereal');
    await page.getByRole('button', { name: /show food search options/i }).click();
    await page.getByRole('button', { name: /search online food databases/i }).click();

    const result = page.getByRole('button', { name: /select merged test cereal/i });
    await expect(result).toHaveCount(2);

    await result.first().focus();

    await expect(page.getByText(/Sources: .*USDA FoodData Central.*Open Food Facts/)).toHaveCount(
      0
    );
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
            createdAt,
          },
        ])
      );
    });

    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('banana');

    await expect(page.getByRole('button', { name: /select banana$/i })).toHaveCount(1);
    await expect(page.getByRole('button', { name: /select banana - raw/i })).toHaveCount(1);
  });

  test('orders search results by keyword relevance across food databases', async ({ page }) => {
    await page.route('https://world.openfoodfacts.org/cgi/search.pl?*', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          products: [
            {
              code: '12345',
              product_name: 'Ranktest Apple slices',
              serving_quantity: 120,
              serving_size: '120 g',
              nutriments: { 'energy-kcal_100g': 57 },
            },
            {
              code: '67890',
              product_name: 'Ranktest Apple',
              serving_quantity: 100,
              serving_size: '100 g',
              nutriments: { 'energy-kcal_100g': 52 },
            },
          ],
        }),
      })
    );

    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('ranktest apple');
    await page.getByRole('button', { name: /show food search options/i }).click();
    await page.getByRole('button', { name: /search online food databases/i }).click();
    await expect(page.getByText('Branded foods', { exact: true })).toBeVisible();
    await expect(page.locator('[aria-label="Select Ranktest Apple"]')).toBeVisible();

    const resultLabels = await page
      .locator('[aria-label^="Select "]')
      .evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));

    expect(resultLabels[0]).toBe('Select Ranktest Apple');
  });

  test('filters food database results by the selected food country', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          units: 'imperial',
          measurementSystem: 'metric',
          theme: 'system',
          countryCode: 'AU',
        })
      );
    });
    await page.route('https://world.openfoodfacts.org/cgi/search.pl?*', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          products: [
            {
              code: '000',
              product_name: 'Countryless Test Cereal',
              serving_quantity: 100,
              serving_size: '100 g',
              nutriments: { 'energy-kcal_100g': 57 },
            },
            {
              code: '111',
              product_name: 'AU Test Cereal',
              serving_quantity: 100,
              serving_size: '100 g',
              countries_tags: ['en:australia'],
              nutriments: { 'energy-kcal_100g': 90 },
            },
            {
              code: '222',
              product_name: 'US Test Cereal',
              serving_quantity: 100,
              serving_size: '100 g',
              countries_tags: ['en:united-states'],
              nutriments: { 'energy-kcal_100g': 100 },
            },
          ],
        }),
      })
    );

    await openFoodSearch(page);

    await expect(page.getByRole('button', { name: /show foods from all countries/i })).toHaveCount(
      0
    );
    await page.getByRole('button', { name: /show food search options/i }).click();
    await expect(
      page.getByRole('button', { name: /show foods from all countries/i })
    ).toBeVisible();
    await page.getByRole('button', { name: /show AU foods only/i }).click();

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('test cereal');
    await page.getByRole('button', { name: /search online food databases/i }).click();

    await expect(page.getByRole('button', { name: /select AU Test Cereal/i })).toBeVisible();
    await expect(
      page.getByRole('button', { name: /select Countryless Test Cereal/i })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /select US Test Cereal/i })).toHaveCount(0);
  });

  test('shows an empty state when all databases return no results', async ({ page }) => {
    await page.route('https://world.openfoodfacts.org/cgi/search.pl?*', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ products: [] }),
      })
    );

    await openFoodSearch(page);

    const searchInput = page.getByRole('textbox', { name: /search food databases/i });
    await searchInput.fill('zzzzzz-no-food-191');
    await page.getByRole('button', { name: /show food search options/i }).click();
    await page.getByRole('button', { name: /search online food databases/i }).click();

    await expect(page.getByText('No foods found')).toBeVisible();
    await expect(page.getByText('Try a different search term.')).toBeVisible();
  });
});
