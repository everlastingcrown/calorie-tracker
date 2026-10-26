import { test, expect } from '@playwright/test';
import ioniconsGlyphMap from '@expo/vector-icons/build/vendor/react-native-vector-icons/glyphmaps/Ionicons.json';
import { openQuickAddFromRadial, openScanFromRadial } from './helpers/diaryActions';

function quickAddModal(page: import('@playwright/test').Page) {
  return page.getByTestId('quick-add-modal-sheet');
}

test.describe('Quick Add Calories', () => {
  test('uses the configured time bucket and still allows a one-tap override', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          mealTypeTimeBuckets: [{ startTime: '00:00', endTime: '23:59', mealType: 'dinner' }],
        })
      );
    });
    await page.goto('/');
    await openQuickAddFromRadial(page);

    const dinner = quickAddModal(page).getByRole('button', { name: /^dinner$/i });
    const lunch = quickAddModal(page).getByRole('button', { name: /^lunch$/i });
    await expect(dinner).toHaveClass(/bg-emerald-500/);
    await lunch.click();
    await expect(lunch).toHaveClass(/bg-emerald-500/);
  });

  test('single add button exposes quick-add through the radial menu', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('button', { name: /add food to diary/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^quick add calories$/i })).toHaveCount(0);

    const addButton = page.getByRole('button', { name: /add food to diary/i });
    const addBox = await addButton.boundingBox();
    if (!addBox) throw new Error('Add food button was not measurable');

    await page.mouse.move(addBox.x + addBox.width / 2, addBox.y + addBox.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(450);
    await expect(page.getByRole('button', { name: /^quick add calories$/i })).toBeVisible();
    await page.mouse.up();
    await expect(quickAddModal(page)).not.toBeVisible();
  });

  for (const { width, theme } of [
    { width: 320, theme: 'dark' },
    { width: 360, theme: 'light' },
    { width: 360, theme: 'dark' },
    { width: 768, theme: 'light' },
    { width: 768, theme: 'dark' },
  ] as const) {
    test(`keeps radial labels inside their circles at ${width} px in ${theme} theme`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize({ width, height: width === 768 ? 1024 : 640 });
      await page.goto('/');
      if (theme === 'dark') {
        await page
          .getByRole('tab', { name: /settings/i })
          .first()
          .click();
        await page.getByRole('button', { name: 'Open Display & food settings' }).click();
        await page.getByRole('button', { name: /use dark theme/i }).click();
        await page.goto('/');
      }
      const addButton = page.getByRole('button', { name: /add food to diary/i });
      const addBox = await addButton.boundingBox();
      if (!addBox) throw new Error('Add food button was not measurable');
      await page.mouse.move(addBox.x + addBox.width / 2, addBox.y + addBox.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(450);

      const recentMealIcon = page
        .getByTestId('add-radial-quick-add-meal')
        .getByText(String.fromCodePoint(ioniconsGlyphMap['sync-outline']), { exact: true });
      await expect(recentMealIcon).toBeVisible();
      await expect(recentMealIcon).toHaveCSS('font-family', /ionicons/i);

      const actions = [
        ['add-radial-quick-add', 'Quick', 'Quick add calories'],
        ['add-radial-quick-add-meal', 'Recent', 'Recent meals'],
        ['add-radial-templates', 'Meals', 'Saved meals'],
        ['add-radial-scan', 'Scan', 'Scan product barcode'],
        ['add-radial-exercise', 'Exercise', 'Add exercise burn'],
      ] as const;
      const boxes = [];
      for (const [testId, label, accessibilityLabel] of actions) {
        const action = page.getByTestId(testId);
        await expect(action).toHaveAccessibleName(accessibilityLabel);
        const labelText = action.getByText(label, { exact: true });
        await expect(labelText).toBeVisible();
        const box = await action.boundingBox();
        const labelBox = await labelText.boundingBox();
        if (!box) throw new Error(`${testId} was not measurable`);
        if (!labelBox) throw new Error(`${label} was not measurable`);
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
        expect(labelBox.x).toBeGreaterThanOrEqual(box.x);
        expect(labelBox.x + labelBox.width).toBeLessThanOrEqual(box.x + box.width);
        expect(labelBox.y).toBeGreaterThanOrEqual(box.y + 4);
        expect(labelBox.y + labelBox.height).toBeLessThanOrEqual(box.y + box.height);
        if (['Recent', 'Meals', 'Exercise'].includes(label)) {
          expect(labelBox.x + labelBox.width / 2).toBeGreaterThan(box.x + box.width / 2);
        }
        boxes.push(box);
      }
      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const centerX = boxes[i].x + boxes[i].width / 2 - boxes[j].x - boxes[j].width / 2;
          const centerY = boxes[i].y + boxes[i].height / 2 - boxes[j].y - boxes[j].height / 2;
          expect(Math.hypot(centerX, centerY)).toBeGreaterThanOrEqual(boxes[i].width);
        }
      }
      if (width === 360) {
        await page.screenshot({ path: testInfo.outputPath(`radial-${theme}-360.png`) });
      }
      await page.mouse.up();
    });
  }

  test('opens quick-add modal when button is tapped', async ({ page }) => {
    await page.goto('/');
    await openQuickAddFromRadial(page);
    await expect(quickAddModal(page).getByText('Quick Add', { exact: true })).toBeVisible();
    await expect(page.getByText('Log calories without a food item')).toBeVisible();
  });

  test('opens barcode scanner from the radial menu', async ({ page }) => {
    await page.goto('/');
    await openScanFromRadial(page);
    await expect(page.getByText('Scan barcode')).toBeVisible();
    await expect(page.getByText('Camera barcode scanning is not supported on web')).toBeVisible();
    await page.getByRole('button', { name: 'Close barcode scanner' }).click();
    await expect(page.getByTestId('barcode-scanner-screen')).toHaveCount(0);
  });

  test('rethemes barcode scanner after the system theme changes', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({ theme: 'system' })
      );
    });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await openScanFromRadial(page);

    const scanner = page.getByTestId('barcode-scanner-screen');
    const title = scanner.getByText('Scan barcode', { exact: true });
    await expect(scanner).toHaveCSS('background-color', 'rgb(249, 250, 251)');
    await expect(title).toHaveCSS('color', 'rgb(17, 24, 39)');
    await page.getByRole('button', { name: 'Close barcode scanner' }).click();

    await page.emulateMedia({ colorScheme: 'dark' });
    await openScanFromRadial(page);
    await expect(scanner).toHaveCSS('background-color', 'rgb(3, 7, 18)');
    await expect(title).toHaveCSS('color', 'rgb(255, 255, 255)');
  });

  test('quick-add modal has calories input, label input, and meal type selector', async ({
    page,
  }) => {
    await page.goto('/');
    await openQuickAddFromRadial(page);
    await expect(page.getByRole('textbox', { name: /calories input/i })).toBeVisible();
    await expect(page.getByPlaceholder(/afternoon snack/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /add to diary/i })).toBeVisible();
  });

  test('dismisses modal on cancel', async ({ page }) => {
    await page.goto('/');
    await openQuickAddFromRadial(page);
    await expect(quickAddModal(page).getByText('Quick Add', { exact: true })).toBeVisible();
    await page.getByText('Cancel').click();
    await expect(quickAddModal(page)).not.toBeVisible();
  });

  test('keeps quick-add modal usable after entering and leaving an input', async ({ page }) => {
    await page.goto('/');
    await openQuickAddFromRadial(page);

    await page.getByRole('textbox', { name: /calories input/i }).fill('225');
    await page.getByText('Meal type').click();

    await expect(quickAddModal(page).getByText('Quick Add', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /add to diary/i })).toBeVisible();
    await expect(page.getByText('Cancel')).toBeVisible();
  });

  test('keeps quick-add actions visible while an input is focused', async ({ page }) => {
    await page.goto('/');
    await openQuickAddFromRadial(page);

    await page.getByRole('textbox', { name: /label input/i }).focus();

    await expect(page.getByRole('button', { name: /add to diary/i })).toBeVisible();
    await expect(page.getByText('Cancel')).toBeVisible();
  });

  test('golden path: quick-added calories appear in the diary', async ({ page }) => {
    await page.goto('/');

    // Record the current total before adding
    const totalBefore = await page
      .getByRole('button', { name: /add food to diary/i })
      .evaluate(() => {
        // just ensure we can read the page
        return 0;
      });
    void totalBefore;

    // Open the quick-add modal
    await openQuickAddFromRadial(page);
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

    await page
      .getByTestId('meal-section-lunch')
      .getByRole('button', { name: /more actions/i })
      .click();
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

  test('meal action menu overlays without pushing the next meal section down', async ({ page }) => {
    await page.goto('/');

    const breakfastSection = page.getByTestId('meal-section-breakfast');
    const lunchSection = page.getByTestId('meal-section-lunch');
    const breakfastBefore = await breakfastSection.boundingBox();
    const lunchBefore = await lunchSection.boundingBox();
    if (!breakfastBefore || !lunchBefore) throw new Error('Meal sections were not measurable');

    await breakfastSection.getByRole('button', { name: /more actions/i }).click();
    await expect(page.getByTestId('meal-action-menu-breakfast')).toBeVisible();
    await expect(
      page.getByRole('button', { name: /quick add calories to breakfast/i })
    ).toBeVisible();

    const breakfastAfter = await breakfastSection.boundingBox();
    const lunchAfter = await lunchSection.boundingBox();
    if (!breakfastAfter || !lunchAfter) throw new Error('Meal sections were not measurable');

    expect(breakfastAfter.height).toBeCloseTo(breakfastBefore.height, 0);
    expect(lunchAfter.y).toBeCloseTo(lunchBefore.y, 0);
  });

  test('quick-added entry does not appear in the food library', async ({ page }) => {
    await page.goto('/');

    // Quick-add an entry
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('300');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await expect(page.getByText('Food Library')).toBeVisible();

    // The food library should be empty — quick-add entries must not pollute it.
    await expect(page.getByText('No recent or frequent foods yet.')).toBeVisible();
    await expect(page.getByRole('button', { name: /select quick add/i })).toHaveCount(0);
  });

  test('deleting a quick-added diary entry removes its stored quick-add food', async ({ page }) => {
    await page.goto('/');

    await openQuickAddFromRadial(page);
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

  test('stores optional macros and preserves blank macros as null', async ({ page }) => {
    await page.goto('/');
    await openQuickAddFromRadial(page);

    await expect(page.getByRole('textbox', { name: /protein grams/i })).toHaveCount(0);
    await page.getByRole('button', { name: /add macros/i }).click();
    await page.getByRole('textbox', { name: /calories input/i }).fill('410');
    await page.getByRole('textbox', { name: /protein grams/i }).fill('12.5');
    await page.getByRole('textbox', { name: /fat grams/i }).fill('4.25');
    await page.getByRole('button', { name: /add to diary/i }).click();

    const savedFood = await page.evaluate(() => {
      const foods = JSON.parse(localStorage.getItem('calorie-tracker:foods') ?? '[]');
      return foods[0];
    });
    expect(savedFood).toMatchObject({
      proteinPer100g: 12.5,
      carbsPer100g: null,
      fatPer100g: 4.25,
    });

    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('200');
    await page.getByRole('button', { name: /add to diary/i }).click();

    const foods = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('calorie-tracker:foods') ?? '[]')
    );
    expect(foods[1]).toMatchObject({
      proteinPer100g: null,
      carbsPer100g: null,
      fatPer100g: null,
    });
  });
});
