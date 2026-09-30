import { test, expect } from '@playwright/test';
import { openQuickAddFromRadial } from './helpers/diaryActions';

async function addMacroFood(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /add food to diary/i }).click();
  await page.getByRole('button', { name: /create new food manually/i }).click();
  await page.getByRole('textbox', { name: /food name/i }).fill('Macro bowl');
  await page.getByRole('textbox', { name: /calories/i }).fill('200');
  await page.getByRole('textbox', { name: /^quantity$/i }).fill('100');
  await page.getByRole('textbox', { name: /protein per 100g/i }).fill('20');
  await page.getByRole('textbox', { name: /carbs per 100g/i }).fill('30');
  await page.getByRole('textbox', { name: /fat per 100g/i }).fill('10');
  await page.getByText('Add to diary').click();
}

async function addFoodWithoutMacros(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /add food to diary/i }).click();
  await page.getByRole('button', { name: /create new food manually/i }).click();
  await page.getByRole('textbox', { name: /food name/i }).fill('Mystery stew');
  await page.getByRole('textbox', { name: /calories/i }).fill('180');
  await page.getByRole('textbox', { name: /^quantity$/i }).fill('125');
  await page.getByText('Add to diary').click();
}

test.describe('Nutrition breakdown', () => {
  test('shows current macros without goals or progress tracks in both themes', async ({ page }) => {
    await addMacroFood(page);

    for (const theme of ['light', 'dark']) {
      if (theme === 'dark') {
        await page.goto('/settings/display');
        await page.getByRole('button', { name: /use dark theme/i }).click();
        await page.goto('/');
      }
      await page.getByRole('button', { name: /show macros diary summary/i }).click();

      const macros = page.getByTestId('diary-macro-target-summary');
      await expect(macros).toBeVisible();
      await expect(page.getByTestId('diary-macro-protein')).toContainText('20g');
      await expect(page.getByTestId('diary-macro-carbs')).toContainText('30g');
      await expect(page.getByTestId('diary-macro-fat')).toContainText('10g');
      await expect(macros.getByText(/\/|—/)).toHaveCount(0);
      await expect(macros.getByRole('progressbar')).toHaveCount(0);
      await expect(macros.locator('.rounded-full.overflow-hidden')).toHaveCount(0);
    }
  });

  test('shows zero consumed against macro targets when no food is logged', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: /use grams macro approach/i }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await page.goto('/');
    await page.getByRole('button', { name: /show macros diary summary/i }).click();

    await expect(page.getByTestId('diary-macro-target-summary')).toBeVisible();
    await expect(page.getByText('0 / 150g')).toBeVisible();
    await expect(page.getByText('0 / 200g')).toBeVisible();
    await expect(page.getByText('0 / 66.7g')).toBeVisible();
    await expect(page.getByText('Macros unknown', { exact: true })).toHaveCount(0);
  });

  test('keeps diary macros in grams when switching from grams to percentage targets', async ({
    page,
  }) => {
    await page.goto('/settings/goals');
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Grams macro approach' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await addMacroFood(page);
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('200');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('2000 kcal');
    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByTestId('diary-macro-protein')).toContainText('20 / 150g');

    await page.goto('/settings/goals');
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Percentage macro approach' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await page.goto('/');
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('200');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('2000 kcal');
    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByTestId('diary-macro-protein')).toContainText('20 / 150g');
    await expect(page.getByTestId('diary-macro-carbs')).toContainText('30 / 200g');
    await expect(page.getByTestId('diary-macro-fat')).toContainText('10 / 66.7g');
    await expect(page.getByLabel('Protein, 20 grams current, 150 grams target')).toBeVisible();
  });

  test('shows a compact daily macro summary and per-meal macros', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: /use grams macro approach/i }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await addMacroFood(page);

    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByText('Macros').first()).toBeVisible();
    await expect(page.getByText('Protein').first()).toBeVisible();
    await expect(page.getByText('20 / 150g').first()).toBeVisible();
    await expect(page.getByLabel(/protein, 20 grams current, 150 grams target/i)).toBeVisible();
    await expect(page.getByTestId('diary-macro-protein-progress')).toBeVisible();
    await expect(page.getByText(/P 20g .* C 30g .* F 10g/).first()).toBeVisible();
    await expect(page.getByTestId('diary-macro-details').getByText(/7-day avg/i)).toHaveCount(0);

    const summaryBox = await page.getByTestId('diary-macro-target-summary').boundingBox();
    expect(summaryBox).not.toBeNull();
    expect(summaryBox!.x + summaryBox!.width).toBeLessThanOrEqual(320);
    expect((await page.getByTestId('diary-summary-swipe-area').boundingBox())?.height).toBe(80);
  });

  test('labels quick-added calories as unknown macro data', async ({ page }) => {
    await page.goto('/');

    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('300');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(
      page.getByTestId('diary-macro-details').getByText('Macros unknown', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /edit quick add diary entry/i }).getByText(/macros unknown/i)
    ).toBeVisible();
  });

  test('shows unknown grams for foods logged without macro data', async ({ page }) => {
    await page.goto('/');

    await addFoodWithoutMacros(page);

    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(
      page.getByTestId('diary-macro-details').getByText('Macros unknown', { exact: true })
    ).toBeVisible();
    await expect(page.getByText('NaN')).toHaveCount(0);
    await expect(page.getByText('undefined')).toHaveCount(0);
  });
});
