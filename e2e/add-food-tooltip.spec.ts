import { expect, test } from '@playwright/test';

test('never shows the old hold tooltip and preserves first-use dismissal tracking', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    window.localStorage.removeItem('calorie-tracker:add-food-hold-tooltip-dismissed');
  });
  await page.reload();

  const addFoodButton = page.getByRole('button', { name: /add food to diary/i });
  await expect(page.getByTestId('add-food-hold-indicator')).toHaveCount(0);

  const tooltip = page.getByTestId('add-food-hold-tooltip');
  await expect(tooltip).toHaveCount(0);
  await expect(page.getByText('More ways to add')).toHaveCount(0);
  await addFoodButton.click();
  await expect(page.getByText('Food Library')).toBeVisible();
  await expect(tooltip).toHaveCount(0);
  await expect(
    page.evaluate(() =>
      window.localStorage.getItem('calorie-tracker:add-food-hold-tooltip-dismissed')
    )
  ).resolves.toBe('1');

  await page.reload();
  await expect(tooltip).toHaveCount(0);
  await expect(page.getByText('More ways to add')).toHaveCount(0);
});

for (const theme of ['Light', 'Dark']) {
  for (const width of [320, 390]) {
    test(`shows hold progress above either thumb at ${width}px in ${theme} theme`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/');
      await page
        .getByRole('tab', { name: /settings/i })
        .first()
        .click();
      await page.getByRole('button', { name: 'Open Display & food settings' }).click();
      await page.getByRole('button', { name: `Use ${theme} theme` }).click();
      await page.goto('/');

      const addFoodButton = page.getByRole('button', { name: /add food to diary/i });
      const box = await addFoodButton.boundingBox();
      if (!box) throw new Error('Add food button was not measurable');

      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      const indicator = page.getByTestId('add-food-hold-indicator');
      await expect(indicator).toBeVisible();
      await expect(indicator).toContainText('HOLD FOR MORE');
      const indicatorBox = await indicator.boundingBox();
      if (!indicatorBox) throw new Error('Hold indicator was not measurable');
      // Keep the whole pill above the press area with clearance for either thumb.
      expect(indicatorBox.y + indicatorBox.height).toBeLessThanOrEqual(box.y - 32);
      expect(indicatorBox.x).toBeGreaterThanOrEqual(0);
      expect(indicatorBox.x + indicatorBox.width).toBeLessThanOrEqual(width);
      expect(indicatorBox.x + indicatorBox.width).toBeCloseTo(box.x + box.width, 0);
      await expect(page.getByRole('button', { name: /^quick add calories$/i })).toBeVisible();
      await page.mouse.up();
      await expect(page.getByTestId('add-food-hold-indicator')).toHaveCount(0);
    });
  }
}

test('releasing before the hold threshold keeps the tap action', async ({ page }) => {
  await page.goto('/');
  const addFoodButton = page.getByRole('button', { name: /add food to diary/i });
  const box = await addFoodButton.boundingBox();
  if (!box) throw new Error('Add food button was not measurable');

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByTestId('add-food-hold-indicator')).toBeVisible();
  await page.mouse.up();

  await expect(page.getByTestId('add-food-hold-indicator')).toHaveCount(0);
  await expect(page.getByText('Food Library')).toBeVisible();
  await expect(page.getByRole('button', { name: /^quick add calories$/i })).toHaveCount(0);
});
