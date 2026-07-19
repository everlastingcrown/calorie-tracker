import { test, expect } from '@playwright/test';

test.describe('Diary library foods', () => {
  test.describe.configure({ mode: 'serial' });

  test('opens the food library from a meal and logs the food to that meal', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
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
    await expect(page.getByText('By weight')).toBeVisible();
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

  test('uses the saved food when an online result matches in the fallback serving path', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:foods',
        JSON.stringify([
          {
            id: 'saved-fallback-match',
            name: 'Fallback Match Food',
            caloriesPer100g: 200,
            proteinPer100g: 10,
            carbsPer100g: 20,
            fatPer100g: 5,
            servingSizeG: 40,
            servingUnit: 'g',
            barcode: '123450000705',
            source: 'user',
            countryCode: 'US',
            createdAt: '2026-01-01T00:00:00.000Z',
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
              code: '123450000705',
              product_name: 'Fallback Match Food',
              nutriments: { 'energy-kcal_100g': 50 },
            },
          ],
        }),
      })
    );

    await page.goto('/');
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('fallback match');
    await page.getByRole('button', { name: /show food search options/i }).click();
    await page.getByRole('button', { name: /search online food databases/i }).click();
    await page
      .getByRole('button', { name: /select fallback match food/i })
      .filter({ hasText: /50 kcal/ })
      .click();

    await expect(page.getByText('200 kcal per 100g')).toBeVisible();
  });

  test('shows every stored serving description and resets its quantity to one', async ({
    page,
  }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /add food from library to breakfast/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('Chocolate, milk');
    await page
      .getByRole('button', { name: /select chocolate, milk/i })
      .first()
      .click();

    await expect(page.getByText('1 bar mini', { exact: true })).toBeVisible();
    await expect(page.getByText('1 bar regular', { exact: true })).toBeVisible();
    await expect(page.getByText('1 egg medium', { exact: true })).toBeVisible();
    await expect(page.getByText('High confidence · 95%').first()).toBeVisible();
    await expect(page.getByTestId('food-data-quality-indicator')).toContainText(
      'Data quality: High · 95% confidence'
    );
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('1');

    await page.getByRole('button', { name: /library food unit 1 bar regular/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('1');
  });
});
