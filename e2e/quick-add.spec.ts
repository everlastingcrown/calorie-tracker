import { test, expect } from '@playwright/test';

function globalQuickAddButton(page: import('@playwright/test').Page) {
  return page.getByRole('button', { name: /^quick add calories$/i });
}

function quickAddModal(page: import('@playwright/test').Page) {
  return page.getByTestId('quick-add-modal-sheet');
}

test.describe('Quick Add Calories', () => {
  test('quick-add button is visible on diary screen', async ({ page }) => {
    await page.goto('/');
    await expect(globalQuickAddButton(page)).toBeVisible();
  });

  test('opens quick-add modal when button is tapped', async ({ page }) => {
    await page.goto('/');
    await globalQuickAddButton(page).click();
    await expect(quickAddModal(page).getByText('Quick Add', { exact: true })).toBeVisible();
    await expect(page.getByText('Log calories without a food item')).toBeVisible();
  });

  test('quick-add modal has calories input, label input, and meal type selector', async ({
    page,
  }) => {
    await page.goto('/');
    await globalQuickAddButton(page).click();
    await expect(page.getByRole('textbox', { name: /calories input/i })).toBeVisible();
    await expect(page.getByPlaceholder(/afternoon snack/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /add to diary/i })).toBeVisible();
  });

  test('dismisses modal on cancel', async ({ page }) => {
    await page.goto('/');
    await globalQuickAddButton(page).click();
    await expect(quickAddModal(page).getByText('Quick Add', { exact: true })).toBeVisible();
    await page.getByText('Cancel').click();
    await expect(quickAddModal(page)).not.toBeVisible();
  });

  test('keeps quick-add modal usable after entering and leaving an input', async ({ page }) => {
    await page.goto('/');
    await globalQuickAddButton(page).click();

    await page.getByRole('textbox', { name: /calories input/i }).fill('225');
    await page.getByText('Meal type').click();

    await expect(quickAddModal(page).getByText('Quick Add', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /add to diary/i })).toBeVisible();
    await expect(page.getByText('Cancel')).toBeVisible();
  });

  test('keeps quick-add actions visible while an input is focused', async ({ page }) => {
    await page.goto('/');
    await globalQuickAddButton(page).click();

    await page.getByRole('textbox', { name: /label input/i }).focus();

    await expect(page.getByRole('button', { name: /add to diary/i })).toBeVisible();
    await expect(page.getByText('Cancel')).toBeVisible();
  });

  test('golden path: quick-added calories appear in the diary', async ({ page }) => {
    await page.goto('/');

    // Record the current total before adding
    const totalBefore = await page
      .getByRole('button', { name: /^quick add calories$/i })
      .evaluate(() => {
        // just ensure we can read the page
        return 0;
      });
    void totalBefore;

    // Open the quick-add modal
    await globalQuickAddButton(page).click();
    await expect(page.getByRole('textbox', { name: /calories input/i })).toBeVisible();

    // Enter 450 calories with a label and select Lunch
    await page.getByRole('textbox', { name: /calories input/i }).fill('450');
    await page.getByRole('textbox', { name: /label input/i }).fill('afternoon snack');
    await quickAddModal(page)
      .getByRole('button', { name: /^lunch$/i })
      .click();

    // Submit
    await page.getByRole('button', { name: /add to diary/i }).click();

    // Modal should close
    await expect(page.getByText('Log calories without a food item')).not.toBeVisible();

    // The entry and calorie total should now be visible in the diary
    await expect(page.getByText('afternoon snack')).toBeVisible();
    await expect(page.getByText('450 kcal').first()).toBeVisible();
  });

  test('meal quick-add button logs calories to that meal section', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /quick add calories to lunch/i }).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('222');
    await page.getByRole('textbox', { name: /label input/i }).fill('lunch quick calories');
    await page.getByRole('button', { name: /add to diary/i }).click();

    const lunchSection = page.getByTestId('meal-section-lunch');
    await expect(lunchSection.getByText('lunch quick calories')).toBeVisible();
    await expect(
      lunchSection.getByRole('button', { name: /edit lunch quick calories/i })
    ).toBeVisible();
  });

  test('quick-added entry does not appear in the food library', async ({ page }) => {
    await page.goto('/');

    // Quick-add an entry
    await globalQuickAddButton(page).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('300');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await expect(page.getByText('Food Library')).toBeVisible();

    // The food library should be empty — quick-add entries must not pollute it.
    await expect(page.getByText('No recent foods yet.')).toBeVisible();
    await expect(page.getByRole('button', { name: /select quick add/i })).toHaveCount(0);
  });

  test('deleting a quick-added diary entry removes its stored quick-add food', async ({ page }) => {
    await page.goto('/');

    await globalQuickAddButton(page).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('360');
    await page.getByRole('textbox', { name: /label input/i }).fill('temporary quick add');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await expect(page.getByText('temporary quick add')).toBeVisible();
    await expect(
      page.evaluate(() => JSON.parse(window.localStorage.getItem('calorie-tracker:foods') ?? '[]'))
    ).resolves.toHaveLength(1);

    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /remove temporary quick add diary entry/i }).click();

    await expect(page.getByText('temporary quick add')).toHaveCount(0);
    await expect(
      page.evaluate(() => JSON.parse(window.localStorage.getItem('calorie-tracker:foods') ?? '[]'))
    ).resolves.toEqual([]);
  });
});
