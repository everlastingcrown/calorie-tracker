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
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('1');

    await page.getByRole('button', { name: /library food unit 1 bar regular/i }).click();
    await expect(page.getByRole('textbox', { name: /library food quantity/i })).toHaveValue('1');
  });
});
