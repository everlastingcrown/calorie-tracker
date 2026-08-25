import { test, expect } from '@playwright/test';
import { openQuickAddFromRadial } from './helpers/diaryActions';

async function addMacroFood(page: import('@playwright/test').Page) {
  await page.getByRole('tab', { name: /diary/i }).first().click();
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
  await page.getByRole('tab', { name: /diary/i }).first().click();
  await page.getByRole('button', { name: /add food to diary/i }).click();
  await page.getByRole('button', { name: /create new food manually/i }).click();
  await page.getByRole('textbox', { name: /food name/i }).fill('Mystery stew');
  await page.getByRole('textbox', { name: /calories/i }).fill('180');
  await page.getByRole('textbox', { name: /^quantity$/i }).fill('125');
  await page.getByText('Add to diary').click();
}

test.describe('Nutrition breakdown', () => {
  test('shows a compact daily macro summary and per-meal macros', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    await page.getByRole('button', { name: /use macro targets in percentage/i }).click();
    await page.getByRole('textbox', { name: /protein target input/i }).fill('30');
    await page.getByRole('textbox', { name: /carbs target input/i }).fill('40');
    await page.getByRole('textbox', { name: /fat target input/i }).fill('30');
    await page.getByRole('button', { name: /save daily calorie target/i }).click();

    await addMacroFood(page);

    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByText('Macros').first()).toBeVisible();
    await expect(page.getByText('Protein').first()).toBeVisible();
    await expect(page.getByText('20g · 28 / 30%').first()).toBeVisible();
    await expect(
      page.getByLabel(/protein, 20 grams logged, 28 percent current, 30 percent target/i)
    ).toBeVisible();
    await expect(page.getByTestId('diary-macro-protein-progress')).toBeVisible();
    const splitWidths = await Promise.all(
      ['protein', 'carbs', 'fat'].map(async (macro) =>
        page
          .getByTestId(`diary-macro-${macro}-split`)
          .evaluate((element) => Number.parseFloat((element as HTMLElement).style.width))
      )
    );
    expect(splitWidths[0]).toBeCloseTo(100 / 3);
    expect(splitWidths[1]).toBeCloseTo(50);
    expect(splitWidths[2]).toBeCloseTo(100 / 6);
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
