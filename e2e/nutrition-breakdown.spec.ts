import { test, expect } from '@playwright/test';

async function addMacroFood(page: import('@playwright/test').Page) {
  await page
    .getByRole('tab', { name: /search/i })
    .first()
    .click();
  await page.getByRole('button', { name: /add food/i }).click();
  await page.getByRole('textbox', { name: /food name/i }).fill('Macro bowl');
  await page.getByRole('textbox', { name: /calories per 100g/i }).fill('200');
  await page.getByRole('textbox', { name: /serving size/i }).fill('100');
  await page.getByRole('textbox', { name: /protein per 100g/i }).fill('20');
  await page.getByRole('textbox', { name: /carbs per 100g/i }).fill('30');
  await page.getByRole('textbox', { name: /fat per 100g/i }).fill('10');
  await page.getByText('Add to Library').click();
}

test.describe('Nutrition breakdown', () => {
  test('shows daily macro totals, percentages, per-meal macros, and weekly averages', async ({
    page,
  }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    await page.getByRole('textbox', { name: /protein target input/i }).fill('120');
    await page.getByRole('textbox', { name: /carbs target input/i }).fill('180');
    await page.getByRole('textbox', { name: /fat target input/i }).fill('60');
    await page.getByRole('button', { name: /save daily calorie target/i }).click();

    await addMacroFood(page);
    await page.getByRole('button', { name: /log macro bowl/i }).click();
    await page.getByRole('textbox', { name: /food quantity/i }).fill('100');
    await page.getByRole('button', { name: /add to today's diary/i }).click();

    await page.getByRole('tab', { name: /diary/i }).first().click();
    await page.getByRole('button', { name: /show diary details/i }).click();
    await expect(page.getByText('Macros').first()).toBeVisible();
    await expect(page.getByText('Protein').first()).toBeVisible();
    await expect(page.getByText('20g').first()).toBeVisible();
    await expect(page.getByText(/28% .*120g target/).first()).toBeVisible();
    await expect(page.getByText(/P 20g .* C 30g .* F 10g/).first()).toBeVisible();
    await expect(page.getByText(/7-day avg P 2.9g .* C 4.3g .* F 1.4g/).first()).toBeVisible();
  });

  test('labels quick-added calories as unknown macro data', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /quick add calories/i }).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('300');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByRole('button', { name: /show diary details/i }).click();
    await expect(page.getByText('Macro data unknown')).toBeVisible();
    await expect(page.getByText('Macros unknown')).toBeVisible();
  });
});
