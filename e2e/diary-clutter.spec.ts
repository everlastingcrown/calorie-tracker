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

  test('keeps secondary diary details collapsed until requested', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByText('Today').first()).toBeVisible();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('0');
    await expect(page.getByTestId('diary-current-energy-unit')).toHaveText('kcal');
    await expect(page.getByText('current').first()).toBeVisible();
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
    await expect(page.getByText('Saved Meals')).toHaveCount(0);
    await expect(page.getByTestId('home-nutrition-summary-card')).toHaveCount(0);
    await expect(page.getByText(/^Details$/)).toHaveCount(0);

    const detailsBar = page.getByTestId('diary-details-drag-bar');
    await expect(detailsBar).toBeVisible();

    const dragBox = await detailsBar.boundingBox();
    if (!dragBox) throw new Error('Diary details drag bar was not measurable');

    const dragX = dragBox.x + dragBox.width / 2;
    const dragY = dragBox.y + dragBox.height / 2;
    await page.mouse.move(dragX, dragY);
    await page.mouse.down();
    await page.mouse.move(dragX, dragY + 56, { steps: 6 });
    await page.mouse.up();

    await expect(page.getByText('Weekly average')).toBeVisible();
    await expect(page.getByText('Macros', { exact: true })).toBeVisible();
    await expect(page.getByText('Saved Meals')).toBeVisible();

    const expandedDragBox = await detailsBar.boundingBox();
    if (!expandedDragBox) throw new Error('Expanded diary details drag bar was not measurable');

    const expandedDragX = expandedDragBox.x + expandedDragBox.width / 2;
    const expandedDragY = expandedDragBox.y + expandedDragBox.height / 2;
    await page.mouse.move(expandedDragX, expandedDragY);
    await page.mouse.down();
    await page.mouse.move(expandedDragX, expandedDragY - 56, { steps: 6 });
    await page.mouse.up();

    await expect(page.getByText('Weekly average')).toHaveCount(0);
    await expect(page.getByText('Macros', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Saved Meals')).toHaveCount(0);
  });
});
