import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`new food rejects invalid macros before writing in ${theme} theme`, async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem('calorie-tracker:food-long-press-hint-dismissed', '1');
    });
    if (theme === 'dark') {
      await page.goto('/settings/display');
      await page.getByRole('button', { name: /use dark theme/i }).click();
    }
    await page.goto('/');
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('button', { name: /create new food manually/i }).click();
    await expect(page.getByRole('dialog')).toContainText('Macros per 100g');
    await page.getByRole('textbox', { name: 'Food name', exact: true }).fill('Validated bowl');
    await page.getByRole('textbox', { name: 'Calories', exact: true }).fill('200');
    const stored = () =>
      page.evaluate(() => ({
        foods: localStorage.getItem('calorie-tracker:foods'),
        entries: localStorage.getItem('calorie-tracker:diary-entries'),
      }));
    const before = await stored();
    const energy = page.getByRole('textbox', { name: 'Calories', exact: true });
    for (const value of ['', ' ', '-1', 'NaN', 'Infinity', '12abc']) {
      await test.step(`reject energy ${JSON.stringify(value)}`, async () => {
        await energy.fill(value);
        await page.getByRole('button', { name: 'Add to diary', exact: true }).click();
        await expect(page.getByTestId('new-food-validation-error')).toContainText(
          'positive finite energy'
        );
        expect(await stored()).toEqual(before);
      });
    }
    await energy.fill('200');
    const quantity = page.getByRole('textbox', { name: 'Quantity', exact: true });
    for (const value of ['', ' ', '0', '-1', 'NaN', 'Infinity', '12abc']) {
      await quantity.fill(value);
      await page.getByRole('button', { name: 'Add to diary', exact: true }).click();
      await expect(page.getByTestId('new-food-validation-error')).toContainText(
        'positive finite quantity'
      );
      expect(await stored()).toEqual(before);
    }
    await quantity.fill('100');
    await energy.fill('1e308');
    await quantity.fill('0.01');
    await page.getByRole('button', { name: 'Add to diary', exact: true }).click();
    await expect(page.getByTestId('new-food-validation-error')).toContainText(
      'finite nutrition per 100g'
    );
    expect(await stored()).toEqual(before);
    await energy.fill('200');
    await quantity.fill('100');
    for (const label of ['Protein per 100g', 'Carbs per 100g', 'Fat per 100g']) {
      const input = page.getByRole('textbox', { name: label, exact: true });
      for (const value of ['-1', 'NaN', 'Infinity', '1e999', '12abc', 'abc']) {
        await input.fill(value);
        await page.getByRole('button', { name: 'Add to diary', exact: true }).click();
        await expect(page.getByTestId('new-food-validation-error')).toContainText(
          'finite, non-negative numbers'
        );
        expect(await stored()).toEqual(before);
      }
      await input.fill('');
    }
    await page.getByRole('textbox', { name: 'Protein per 100g', exact: true }).fill('12.5');
    await page.getByRole('button', { name: 'Add to diary', exact: true }).click();
    await expect(page.getByText('Add Food', { exact: true })).toHaveCount(0);
    const foods = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('calorie-tracker:foods') ?? '[]')
    );
    expect(foods.find((food: { name: string }) => food.name === 'Validated bowl')).toMatchObject({
      proteinPer100g: 12.5,
      carbsPer100g: 0,
      fatPer100g: 0,
    });
  });
}
