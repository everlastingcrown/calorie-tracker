import { test, expect } from '@playwright/test';
import { openQuickAddFromRadial } from './helpers/diaryActions';

test.describe('Calorie targets', () => {
  for (const theme of ['Light', 'Dark']) {
    test(`explains macro calories in ${theme.toLowerCase()} theme`, async ({ page }) => {
      await page.goto('/settings/display');
      await page.getByRole('button', { name: `Use ${theme} theme`, exact: true }).click();
      await page.goto('/settings/goals');
      const calories = page.getByRole('textbox', { name: /daily calorie target input/i });
      const before = await calories.inputValue();
      const info = page.getByRole('button', { name: 'How calories are derived from macros' });
      await expect(info).toHaveAttribute('aria-expanded', 'false');
      await expect(page.getByText(/Base inputs/)).toHaveCount(0);
      await info.focus();
      await page.keyboard.press('Enter');
      await expect(info).toHaveAttribute('aria-expanded', 'true');
      await expect(page.getByTestId('macro-calories-info')).toContainText(
        'daily macro calories = protein × 4 + carbs × 4 + fat × 9'
      );
      await expect(page.getByTestId('macro-calories-info')).toContainText('1740 kcal/day');
      await expect(calories).toHaveValue(before);
      await info.click();
      await expect(page.getByTestId('macro-calories-info')).toHaveCount(0);
    });

    test(`exposes bodyweight help accessibly in ${theme.toLowerCase()} theme`, async ({ page }) => {
      await page.goto('/settings/display');
      await page.getByRole('button', { name: `Use ${theme} theme`, exact: true }).click();
      await page.goto('/settings/goals');
      await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
      const info = page.getByRole('button', { name: 'About bodyweight macro approach' });
      const copy = page.getByTestId('bodyweight-macro-info');
      await expect(info).toHaveAttribute('aria-expanded', 'false');
      const bounds = await info.boundingBox();
      expect(bounds?.width).toBeGreaterThanOrEqual(44);
      expect(bounds?.height).toBeGreaterThanOrEqual(44);
      await info.focus();
      await page.keyboard.press('Enter');
      await expect(info).toHaveAttribute('aria-expanded', 'true');
      await expect(copy).toHaveAttribute('aria-live', 'polite');
      await expect(copy).toContainText('source of truth');
      await info.click();
      await expect(info).toHaveAttribute('aria-expanded', 'false');
      await expect(copy).toHaveCount(0);
      await info.click();
      await page.getByRole('button', { name: 'Use Percentage macro approach' }).click();
      await expect(copy).toHaveCount(0);
      await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
      await expect(info).toHaveAttribute('aria-expanded', 'false');
    });

    test(`loads calculator and bodyweight lock assets in ${theme.toLowerCase()} theme`, async ({
      page,
    }, testInfo) => {
      await page.goto('/settings/display');
      await page.getByRole('button', { name: `Use ${theme} theme`, exact: true }).click();
      await page.goto('/settings/goals');
      const cog = page.getByTestId('target-calculator-cog-icon');
      await expect(cog).toBeVisible();
      const imageLoaded = (element: HTMLElement) => {
        const image = element.querySelector('img');
        return !!image && image.complete && image.naturalWidth > 0;
      };
      await expect.poll(() => cog.evaluate(imageLoaded)).toBe(true);
      await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
      await page.getByRole('button', { name: 'Use Bodyweight macro approach' }).click();
      for (const field of ['protein', 'carbs', 'fat']) {
        const icon = page.getByTestId(`macro-${field}-lock-icon`);
        await expect(icon).toBeVisible();
        await expect.poll(() => icon.evaluate(imageLoaded)).toBe(true);
        const button = page.getByRole('button', { name: new RegExp(`^(Lock|Unlock) ${field}$`) });
        const label = await button.getAttribute('aria-label');
        await button.click();
        await expect(button).toHaveAttribute(
          'aria-label',
          label === `Unlock ${field}` ? `Lock ${field}` : `Unlock ${field}`
        );
        await expect.poll(() => icon.evaluate(imageLoaded)).toBe(true);
      }
      await page.screenshot({
        path: testInfo.outputPath(`calculator-icons-${theme.toLowerCase()}.png`),
      });
      await page.getByRole('button', { name: 'Open target calorie calculator' }).click();
      await expect(page.getByTestId('target-calorie-calculator-modal')).toBeVisible();
    });
  }

  for (const theme of ['Light', 'Dark']) {
    test(`explains unsafe adjusted calories and recovers in ${theme.toLowerCase()} theme`, async ({
      page,
    }) => {
      await page.goto('/settings/display');
      await page.getByRole('button', { name: `Use ${theme} theme`, exact: true }).click();
      await page.goto('/settings/goals');
      const target = page.getByRole('textbox', { name: /daily calorie target input/i });
      const error = page.getByTestId('calorie-target-validation-error');
      const save = page.getByRole('button', { name: 'Save', exact: true });
      await target.fill('1200');
      await page.getByRole('button', { name: 'Goals dropdown' }).click();
      await page.getByRole('button', { name: 'Calculator goal Lose weight' }).click();
      await page.getByRole('textbox', { name: 'Calculator weekly rate input' }).fill('0.5');
      await expect(error).toContainText(
        'Adjusted target: 650 kcal/day. Safe range: 1000 kcal to 10000 kcal/day.'
      );
      await expect(target).toHaveValue('1200');
      await expect(save).toBeDisabled();
      await page.getByRole('button', { name: 'Goals dropdown' }).click();
      await page.getByRole('button', { name: 'Calculator goal None / maintain weight' }).click();
      await expect(error).toHaveCount(0);
      await expect(save).toBeEnabled();
      await target.fill('6000');
      await page.getByRole('button', { name: 'Activity level dropdown' }).click();
      await page
        .getByRole('button', { name: 'Calculator activity Very active', exact: true })
        .click();
      await expect(error).toContainText(
        'Adjusted target: 11400 kcal/day. Safe range: 1000 kcal to 10000 kcal/day.'
      );
      await expect(target).toHaveValue('6000');
      await expect(save).toBeDisabled();
      await page.getByRole('button', { name: 'Activity level dropdown' }).click();
      await page.getByRole('button', { name: 'Calculator activity None' }).click();
      await expect(error).toHaveCount(0);
      await expect(save).toBeEnabled();
      await save.click();
      await page.reload();
      await expect(target).toHaveValue('6000');
    });
  }

  for (const theme of ['Light', 'Dark']) {
    for (const approach of ['Grams', 'Percentage', 'Bodyweight']) {
      test(`disables Save after restoring effective ${approach.toLowerCase()} targets in ${theme.toLowerCase()} theme`, async ({
        page,
      }) => {
        await page.goto('/settings/display');
        await page.getByRole('button', { name: `Use ${theme} theme`, exact: true }).click();
        await page.goto('/settings/goals');
        const save = page.getByRole('button', { name: 'Save', exact: true });
        const calories = page.getByRole('textbox', { name: /daily calorie target input/i });
        await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
        await page.getByRole('button', { name: `Use ${approach} macro approach` }).click();
        if (approach === 'Bodyweight') {
          await page.getByRole('textbox', { name: /bodyweight in kilograms/i }).fill('80');
          await calories.fill('2400');
        }
        await save.click();
        await expect(save).toBeDisabled();
        const startingCalories = await calories.inputValue();
        const startingTargets = await page.getByTestId('adjusted-calorie-target').textContent();
        const startingMacros = await Promise.all(
          ['protein', 'carbs', 'fat'].map((field) =>
            page.getByTestId(`adjusted-${field}-target`).textContent()
          )
        );
        for (const goal of ['Gain', 'Lose']) {
          const chooseGoal = async (label: string) => {
            await page.getByRole('button', { name: 'Goals dropdown' }).click();
            await page.getByRole('button', { name: `Calculator goal ${label} weight` }).click();
          };
          await chooseGoal(goal);
          const rate = page.getByRole('textbox', { name: 'Calculator weekly rate input' });
          await rate.fill('0.0001');
          await expect(save).toBeDisabled();
          await chooseGoal('None / maintain');
          await expect(save).toBeDisabled();
          await chooseGoal(goal);
          await expect(save).toBeDisabled();
          await rate.fill('0.2');
          await expect(save).toBeEnabled();
          await chooseGoal('None / maintain');
          await expect(save).toBeDisabled();
          await expect(page.getByTestId('adjusted-calorie-target')).toHaveText(startingTargets!);
          for (const [index, field] of ['protein', 'carbs', 'fat'].entries()) {
            await expect(page.getByTestId(`adjusted-${field}-target`)).toHaveText(
              startingMacros[index]!
            );
          }
        }
        await calories.fill(String(Number(startingCalories) + 100));
        await expect(save).toBeEnabled();
        await calories.fill(startingCalories);
        await expect(save).toBeDisabled();
        await calories.fill(String(Number(startingCalories) + 100));
        await save.click();
        await page.reload();
        await expect(calories).toHaveValue(String(Number(startingCalories) + 100));
        await expect(save).toBeDisabled();
      });
    }
  }

  test('starts with 2000 kcal, Grams and Standard, and saves without manual input', async ({
    page,
  }) => {
    await page.goto('/settings/goals');
    const target = page.getByRole('textbox', { name: /daily calorie target input/i });
    await expect(target).toHaveValue('2000');
    await expect(page.getByRole('button', { name: 'Macro approach dropdown' })).toContainText(
      'Grams'
    );
    await expect(page.getByRole('button', { name: 'Macro profile dropdown' })).toContainText(
      'Standard'
    );
    await expect(page.getByRole('textbox', { name: 'Protein target input (g)' })).toHaveValue(
      '150'
    );
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.reload();
    await expect(target).toHaveValue('2000');
    await expect(page.getByRole('button', { name: 'Macro approach dropdown' })).toContainText(
      'Grams'
    );
    await expect(page.getByRole('button', { name: 'Macro profile dropdown' })).toContainText(
      'Standard'
    );
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('calorie-tracker:targets') ?? '[]').at(-1)
    );
    expect(saved).toMatchObject({
      calories: 2000,
      macroApproach: 'grams',
      macroProfile: 'standard',
      proteinG: 150,
      carbsG: 200,
    });

    await page.goto('/settings/display');
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.goto('/settings/goals');
    await expect(target).toHaveValue('2000');
    await expect(page.getByRole('button', { name: 'Macro approach dropdown' })).toContainText(
      'Grams'
    );
    await expect(page.getByRole('button', { name: 'Macro profile dropdown' })).toContainText(
      'Standard'
    );
  });

  test('resets a new target to defaults and displays 2000 kcal in kJ units', async ({ page }) => {
    await page.goto('/settings/display');
    await page.getByRole('button', { name: /use kJ units/i }).click();
    await page.goto('/settings/goals');
    const target = page.getByRole('textbox', { name: /daily calorie target input/i });
    await expect(target).toHaveValue('8368');
    await expect(page.getByRole('textbox', { name: 'Protein target input (g)' })).toHaveValue(
      '150'
    );
    await target.fill('9000');
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use None macro approach' }).click();
    await page.getByRole('button', { name: 'Reset all target changes' }).click();
    await expect(target).toHaveValue('8368');
    await expect(page.getByRole('button', { name: 'Macro approach dropdown' })).toContainText(
      'Grams'
    );
    await expect(page.getByRole('button', { name: 'Macro profile dropdown' })).toContainText(
      'Standard'
    );
  });

  test('preserves saved calorie, approach and profile overrides on open', async ({ page }) => {
    await page.goto('/settings/goals');
    const target = page.getByRole('textbox', { name: /daily calorie target input/i });
    await target.fill('1800');
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Percentage macro approach' }).click();
    await page.getByRole('button', { name: 'Macro profile dropdown' }).click();
    await page.getByRole('button', { name: 'Use High protein macro profile' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const before = await page.evaluate(() => localStorage.getItem('calorie-tracker:targets'));
    await page.reload();
    await expect(target).toHaveValue('1800');
    await expect(page.getByRole('button', { name: 'Macro approach dropdown' })).toContainText(
      'Percentage'
    );
    await expect(page.getByRole('button', { name: 'Macro profile dropdown' })).toContainText(
      'High protein'
    );
    expect(await page.evaluate(() => localStorage.getItem('calorie-tracker:targets'))).toBe(before);
  });

  test('warns before discarding edits and leaves freely after save', async ({ page }) => {
    await page.goto('/settings');
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    const input = page.getByRole('textbox', { name: /daily calorie target input/i });
    const unloadIsBlocked = () =>
      page.evaluate(() => {
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      });
    expect(await unloadIsBlocked()).toBe(false);
    await input.fill('2050');
    expect(await unloadIsBlocked()).toBe(true);
    await page.getByRole('button', { name: 'Back to settings' }).click();
    await expect(page.getByText('You have unsaved changes. Discard them?')).toBeVisible();
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await expect(input).toHaveValue('2050');
    await page.getByRole('button', { name: 'Back to settings' }).click();
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page).toHaveURL(/\/settings\/?$/);

    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await expect(input).not.toHaveValue('2050');
    await input.fill('2100');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    expect(await unloadIsBlocked()).toBe(false);
    await page.getByRole('button', { name: 'Back to settings' }).click();
    await expect(page).toHaveURL(/\/settings\/?$/);
  });

  for (const { approach, profile } of [
    { approach: 'Grams', profile: 'Standard' },
    { approach: 'Percentage', profile: 'Standard' },
    { approach: 'Percentage', profile: 'High protein' },
  ]) {
    test(`${approach} ${profile} macros round-trip a 2000 kcal target`, async ({ page }) => {
      await page.goto('/settings/goals');
      await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
      await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
      await page.getByRole('button', { name: `Use ${approach} macro approach` }).click();
      await page.getByRole('button', { name: 'Macro profile dropdown' }).click();
      await page.getByRole('button', { name: `Use ${profile} macro profile` }).click();

      const apply = page.getByRole('button', { name: 'Apply macros: 2000 kcal' });
      await expect(apply).toBeDisabled();
      if (approach === 'Grams') {
        await expect(page.getByRole('textbox', { name: 'Fat target input (g)' })).toHaveValue(
          '66.67'
        );
      } else {
        await expect(page.getByRole('textbox', { name: 'Protein target input (%)' })).toHaveValue(
          profile === 'Standard' ? '30' : '40'
        );
      }
    });
  }

  test('preserves a manual calorie target when macro grams change', async ({ page }) => {
    await page.goto('/settings/goals');
    const target = page.getByRole('textbox', { name: /daily calorie target input/i });
    await target.fill('2100');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Grams macro approach' }).click();
    await page.getByRole('textbox', { name: 'Protein target input (g)' }).fill('100');
    await page.getByRole('textbox', { name: 'Carbs target input (g)' }).fill('200');
    await page.getByRole('textbox', { name: 'Fat target input (g)' }).fill('80');
    await expect(target).toHaveValue('2100');
    await expect(page.getByRole('button', { name: 'Apply macros: 1920 kcal' })).toBeEnabled();
    await expect(page.getByTestId('adjusted-calorie-target')).toContainText('2100 kcal/day');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.reload();
    await expect(target).toHaveValue('2100');
    await page.getByRole('button', { name: 'Apply macros: 1920 kcal' }).click();
    await expect(target).toHaveValue('1920');
    await expect(page.getByRole('button', { name: 'Apply macros: 1920 kcal' })).toBeDisabled();
  });

  test('keeps adjusted targets beside their inputs on phone and tablet in both themes', async ({
    page,
  }) => {
    await page.goto('/settings/goals');
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');

    for (const width of [320, 768]) {
      await page.setViewportSize({ width, height: 800 });
      for (const field of ['calorie', 'protein', 'carbs', 'fat']) {
        const adjusted = page.getByTestId(`adjusted-${field}-target`);
        await expect(adjusted).toContainText(field === 'calorie' ? 'Adjusted' : 'Final');
        const box = await adjusted.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      }
      const input = await page
        .getByRole('textbox', { name: /daily calorie target input/i })
        .boundingBox();
      const adjusted = await page.getByTestId('adjusted-calorie-target').boundingBox();
      expect(input).not.toBeNull();
      expect(adjusted).not.toBeNull();
      expect(adjusted!.x).toBeGreaterThanOrEqual(input!.x + input!.width);
      expect(adjusted!.y).toBeLessThan(input!.y + input!.height);
      for (const field of ['protein', 'carbs', 'fat']) {
        const macroInput = await page
          .getByRole('textbox', { name: new RegExp(`${field} target input`, 'i') })
          .boundingBox();
        const macroAdjusted = await page.getByTestId(`adjusted-${field}-target`).boundingBox();
        expect(macroInput).not.toBeNull();
        expect(macroAdjusted).not.toBeNull();
        expect(macroAdjusted!.x).toBeGreaterThanOrEqual(macroInput!.x);
        expect(macroAdjusted!.y).toBeGreaterThanOrEqual(macroInput!.y + macroInput!.height);
      }
    }

    await page.goto('/settings/display');
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.goto('/settings/goals');
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    for (const width of [320, 768]) {
      await page.setViewportSize({ width, height: 800 });
      const adjusted = page.getByTestId('adjusted-calorie-target');
      await expect(adjusted).toContainText('2000 kcal/day');
      const box = await adjusted.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      await expect(page.getByTestId('adjusted-protein-target')).toBeVisible();
    }
  });

  test('keeps entered macros and shows final macros after activity adjustment', async ({
    page,
  }) => {
    await page.goto('/settings/goals');
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Grams macro approach' }).click();
    await page.getByRole('textbox', { name: 'Protein target input (g)' }).fill('100');
    await page.getByRole('textbox', { name: 'Carbs target input (g)' }).fill('200');
    await page.getByRole('textbox', { name: 'Fat target input (g)' }).fill('80');
    const enteredCalories = await page
      .getByRole('textbox', { name: /daily calorie target input/i })
      .inputValue();

    await page.getByRole('button', { name: 'Activity level dropdown' }).click();
    await page.getByRole('button', { name: 'Calculator activity None' }).click();
    await expect(page.getByTestId('adjusted-calorie-target')).toContainText(
      `${enteredCalories} kcal/day`
    );
    await expect(page.getByTestId('adjusted-protein-target')).toContainText('100g');
    await expect(page.getByTestId('adjusted-carbs-target')).toContainText('200g');
    await expect(page.getByTestId('adjusted-fat-target')).toContainText('80g');
    await page.getByRole('button', { name: 'Activity level dropdown' }).click();
    await page.getByRole('button', { name: 'Calculator activity Active' }).click();
    await expect(page.getByRole('textbox', { name: /daily calorie target input/i })).toHaveValue(
      enteredCalories
    );
    await expect(page.getByTestId('adjusted-calorie-target')).not.toContainText(
      `${enteredCalories} kcal/day`
    );
    await expect(page.getByTestId('adjusted-protein-target')).not.toContainText('100g');
    await expect(page.getByTestId('final-target-review')).toHaveCount(0);
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    const saved = await page.evaluate(() => {
      const targets = JSON.parse(window.localStorage.getItem('calorie-tracker:targets') ?? '[]');
      return targets.at(-1);
    });
    expect(saved).toMatchObject({ proteinG: 100, carbsG: 200, fatG: 80, activityLevel: 'active' });
    expect(saved.calories).toBeGreaterThan(saved.baseCalories);

    await page.goto('/');
    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByTestId('diary-macro-target-summary')).toBeVisible();
    await expect(page.getByTestId('diary-final-macros')).toHaveCount(0);
  });

  test('explains adjusted grams for every macro and approach and closes on the backdrop', async ({
    page,
  }) => {
    await page.goto('/settings/goals');
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    await page.getByRole('button', { name: 'Activity level dropdown' }).click();
    await page.getByRole('button', { name: 'Calculator activity Active' }).click();
    await expect(page.getByRole('button', { name: 'Activity level dropdown' })).toContainText(
      '×1.725'
    );
    for (const approach of ['Percentage', 'Grams', 'Bodyweight']) {
      await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
      await page.getByRole('button', { name: `Use ${approach} macro approach` }).click();
      if (approach === 'Bodyweight') {
        await page.getByRole('textbox', { name: /bodyweight in kilograms/i }).fill('80');
      }
      for (const field of ['protein', 'carbs', 'fat']) {
        await page.getByRole('button', { name: `Explain adjusted ${field} target` }).click();
        const explanation = page.getByTestId('macro-adjustment-explanation');
        await expect(explanation).toContainText('Base');
        await expect(explanation).toContainText('Activity level (×1.725');
        await expect(explanation).toContainText('Weekly goal');
        if (approach === 'Bodyweight' && field === 'protein') {
          await expect(explanation).toContainText('locked');
        }
        await page.getByLabel('Close macro explanation').click({ position: { x: 2, y: 2 } });
        await expect(explanation).not.toBeVisible();
      }
    }
  });

  test('shows a calm visual offset below and above the calorie target', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('1000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByLabel('Calories, protein, carbs, and fat updated')).toBeVisible();
    await expect(page.getByText(/Current goal:/i)).toHaveCount(0);

    await page.goto('/');
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('0');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('1000 kcal');
    await expect(page.getByTestId('diary-calorie-progress-under-target')).toBeVisible();

    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('900');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('900');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('1000 kcal');
    await expect(page.getByText('Approaching')).toHaveCount(0);
    await expect(page.getByTestId('diary-calorie-progress-under-target')).toBeVisible();
    await expect(page.getByTestId('diary-calorie-progress-over-target')).toHaveCount(0);
    await page.getByRole('button', { name: /show weekly diary summary/i }).click();
    await expect(page.getByText(/900 kcal\/day/)).toBeVisible();

    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('200');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByRole('button', { name: /show calories diary summary/i }).click();
    await expect(page.getByTestId('diary-current-energy-value')).toHaveText('1100');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('1000 kcal');
    await expect(page.getByText('Over target')).toHaveCount(0);
    await expect(page.getByTestId('diary-calorie-progress-under-target')).toHaveCount(0);
    await expect(page.getByTestId('diary-calorie-progress-over-target')).toBeVisible();
  });

  for (const theme of ['Light', 'Dark']) {
    test(`disables matching BMR targets immediately in ${theme.toLowerCase()} theme`, async ({
      page,
    }) => {
      await page.goto('/settings/display');
      await page.getByRole('button', { name: `Use ${theme} theme`, exact: true }).click();
      await page.goto('/settings/goals');
      await page.getByRole('button', { name: 'Open target calorie calculator' }).click();
      const surface = page.getByTestId('target-calorie-calculator-modal');
      await surface.getByRole('textbox', { name: /calculator current weight input/i }).fill('80');
      await surface
        .getByRole('textbox', { name: /calculator height centimeters input/i })
        .fill('180');
      await surface.getByRole('textbox', { name: /calculator age input/i }).fill('36');
      await surface.getByRole('button', { name: 'Save BMR inputs' }).click();
      const targetInput = page.getByRole('textbox', { name: /daily calorie target input/i });
      const bmrButton = page.getByRole('button', { name: 'Apply BMR: 1584 kcal' });
      await targetInput.fill('');
      await expect(bmrButton).toBeEnabled();
      await bmrButton.click();
      await expect(targetInput).toHaveValue('1584');
      await expect(bmrButton).toBeDisabled();
      await expect(bmrButton).toHaveCSS('opacity', '0.5');
      await targetInput.fill('2000');
      await expect(bmrButton).toBeEnabled();
      await targetInput.fill('1584');
      await expect(bmrButton).toBeDisabled();
      await page.getByRole('button', { name: 'Open target calorie calculator' }).click();
      await surface.getByRole('textbox', { name: /calculator age input/i }).fill('37');
      await surface.getByRole('button', { name: 'Save BMR inputs' }).click();
      const updatedButton = page.getByRole('button', { name: 'Apply BMR: 1579 kcal' });
      await expect(updatedButton).toBeEnabled();
      await targetInput.fill('1579');
      await expect(updatedButton).toBeDisabled();
    });
  }

  test('calculates and saves a calorie target from body metrics', async ({ page }) => {
    await page.goto('/settings/goals');
    const targetInput = page.getByRole('textbox', { name: /daily calorie target input/i });
    await expect(
      page.getByRole('button', { name: /Apply BMR: configure body measurements/ })
    ).toBeDisabled();
    await page.getByRole('button', { name: 'Open target calorie calculator' }).click();
    const surface = page.getByTestId('target-calorie-calculator-modal');
    await expect(surface.getByText('Weight (kg)')).toBeVisible();
    await surface.getByRole('textbox', { name: /calculator current weight input/i }).fill('80');
    await surface
      .getByRole('textbox', { name: /calculator height centimeters input/i })
      .fill('180');
    await surface.getByRole('textbox', { name: /calculator age input/i }).fill('36');
    await expect(surface.getByText('Activity level')).toHaveCount(0);
    await expect(surface.getByText('Goal', { exact: true })).toHaveCount(0);
    await expect(surface.getByText('Apply to target')).toHaveCount(0);
    await surface.getByRole('button', { name: 'Save BMR inputs' }).click();
    await expect(surface).not.toBeVisible();
    await expect(targetInput).not.toHaveValue('1584');
    await page.getByRole('button', { name: 'Apply BMR: 1584 kcal' }).click();
    await expect(targetInput).toHaveValue('1584');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Open target calorie calculator' }).click();
    await expect(surface.getByRole('textbox', { name: /calculator age input/i })).toHaveValue('36');
    await expect(targetInput).toHaveValue('1584');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const targets = JSON.parse(
            window.localStorage.getItem('calorie-tracker:targets') ?? '[]'
          ) as Array<{ maintenanceCalories?: number }>;
          return targets.at(-1)?.maintenanceCalories;
        })
      )
      .toBe(1584);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const targets = JSON.parse(
            window.localStorage.getItem('calorie-tracker:targets') ?? '[]'
          ) as Array<{ goalAdjustmentCalories?: number }>;
          return targets.at(-1)?.goalAdjustmentCalories;
        })
      )
      .toBe(0);
  });

  test('keeps calculator safety guidance readable in dark theme', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();

    await page.getByRole('button', { name: 'Open target calorie calculator' }).click();

    await expect(page.getByText(/study sample was ages 19–78/)).toBeVisible();
    const dialog = page.getByTestId('target-calorie-calculator-modal');
    await expect(dialog.getByText('Activity level')).toHaveCount(0);
    await expect(dialog.getByText('Goal', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Close target calorie calculator' }).click();
    const disclaimer = page.getByTestId('calorie-targets-disclaimer');
    await expect(disclaimer).toBeVisible();
    await disclaimer.click();
    await expect(
      page
        .getByTestId('calorie-targets-disclaimer-prompt')
        .getByText(/adults over 78 are not calculated/)
    ).toBeVisible();
    await page.getByRole('button', { name: 'Close calorie targets disclaimer' }).click();
  });

  test('supports imperial body measurements when selected', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use imperial measurement system/i }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('button', { name: 'Open target calorie calculator' }).click();
    await expect(page.getByText('Weight (lb)')).toBeVisible();
    await expect(page.getByText('Height (ft)')).toBeVisible();
    await expect(page.getByText('Height (in)')).toBeVisible();
    await page.getByRole('textbox', { name: /calculator current weight input/i }).fill('180');
    await page.getByRole('textbox', { name: /calculator height feet input/i }).fill('5');
    await page.getByRole('textbox', { name: /calculator height inches input/i }).fill('10');
    await page.getByRole('textbox', { name: /calculator age input/i }).fill('35');
    await page.getByRole('button', { name: 'Save BMR inputs' }).click();
    await expect(page.getByTestId('target-calorie-calculator-modal')).not.toBeVisible();
    await page.getByRole('button', { name: 'Apply BMR: 1592 kcal' }).click();
    await expect(page.getByRole('textbox', { name: /daily calorie target input/i })).toHaveValue(
      '1592'
    );
  });

  test('cancels the calculator without changing the target and traps focus on a small viewport', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
    const page = await context.newPage();
    await page.goto('/settings/goals');
    const targetInput = page.getByRole('textbox', { name: /daily calorie target input/i });
    await targetInput.fill('1800');
    const trigger = page.getByRole('button', { name: 'Open target calorie calculator' });
    await expect(trigger).toBeVisible();
    const inputBounds = await targetInput.boundingBox();
    const triggerBounds = await trigger.boundingBox();
    expect(inputBounds).not.toBeNull();
    expect(triggerBounds).not.toBeNull();
    expect(triggerBounds!.y).toBeGreaterThanOrEqual(inputBounds!.y + inputBounds!.height);
    expect(triggerBounds!.x + triggerBounds!.width).toBeLessThanOrEqual(320);
    await trigger.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Target calorie calculator' })).toBeVisible();
    await dialog.getByRole('textbox', { name: /calculator age input/i }).fill('35');
    await page.keyboard.press('Tab');
    await expect
      .poll(() => page.evaluate(() => document.activeElement?.closest('[role="dialog"]') !== null))
      .toBe(true);
    await dialog.getByRole('button', { name: 'Close target calorie calculator' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(targetInput).toHaveValue('1800');
    await trigger.click();
    await expect(dialog.getByRole('textbox', { name: /calculator age input/i })).toHaveValue('');
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await context.close();
  });

  test('restores bodyweight locks and uses chosen grams when applying macros', async ({ page }) => {
    await page.goto('/settings/goals');
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2400');
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Bodyweight macro approach' }).click();
    await page.getByRole('textbox', { name: /bodyweight in kilograms/i }).fill('80');
    await page.getByRole('textbox', { name: 'Carbs target input (g/kg)' }).fill('4');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.reload();

    await expect(page.getByRole('button', { name: 'Lock carbs' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Carbs target input (g/kg)' })).toHaveValue('4');
    await expect(page.getByRole('button', { name: 'Apply macros: 2720 kcal' })).toBeVisible();
    await page.getByRole('button', { name: 'Activity level dropdown' }).click();
    await page.getByRole('button', { name: 'Calculator activity Active' }).click();
    await expect(page.getByTestId('adjusted-calorie-target')).not.toContainText('2400 kcal/day');
    await expect(page.getByRole('button', { name: 'Apply macros: 2720 kcal' })).toBeVisible();
    await page.getByRole('button', { name: 'Activity level dropdown' }).click();
    await page.getByRole('button', { name: 'Calculator activity None' }).click();
    await page.getByRole('button', { name: 'Unlock fat' }).click();
    await page.getByRole('button', { name: 'Lock carbs' }).click();
    await expect(page.getByRole('button', { name: 'Unlock carbs' })).toBeVisible();
    await expect(page.getByTestId('adjusted-carbs-target')).toContainText('240g');
    await expect(page.getByRole('textbox', { name: 'Fat target input (g/kg)' })).toHaveValue(
      '1.444'
    );
    await expect(page.getByRole('button', { name: 'Apply macros: 2720 kcal' })).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Unlock carbs' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lock fat' })).toBeVisible();
  });

  test('adjusts unlocked bodyweight macros and permits editing calories', async ({ page }) => {
    await page.goto('/settings/goals');
    const calorieInput = page.getByRole('textbox', { name: /daily calorie target input/i });
    const calculatorButton = page.getByRole('button', {
      name: 'Open target calorie calculator',
    });
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Bodyweight macro approach' }).click();
    await page.getByRole('textbox', { name: /bodyweight in kilograms/i }).fill('80');
    await expect(calorieInput).not.toHaveValue('2400');
    await page.getByRole('button', { name: 'Apply macros: 2400 kcal' }).click();
    await expect(calorieInput).toHaveValue('2400');
    await expect(calorieInput).not.toHaveAttribute('readonly');
    await expect(calculatorButton).toBeEnabled();
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'About bodyweight macro approach' }).click();
    await expect(page.getByTestId('bodyweight-macro-info')).toContainText('source of truth');
    await expect(page.getByRole('button', { name: 'Unlock protein' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Unlock fat' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Lock carbs' })).toBeVisible();
    await calorieInput.fill('2600');
    await expect(page.getByTestId('adjusted-carbs-target')).toContainText('290g');
    await page.getByRole('button', { name: 'Lock carbs' }).click();
    await expect(page.getByTestId('macro-target-warning')).toContainText(
      'Saved macros will not match target calories'
    );
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Unlock carbs' }).click();
    await calorieInput.fill('1000');
    await expect(page.getByTestId('macro-target-validation-error')).toContainText('negative');
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await calculatorButton.click();
    const calculator = page.getByTestId('target-calorie-calculator-modal');
    await calculator.getByRole('textbox', { name: /calculator current weight input/i }).fill('80');
    await calculator
      .getByRole('textbox', { name: /calculator height centimeters input/i })
      .fill('180');
    await calculator.getByRole('textbox', { name: /calculator age input/i }).fill('36');
    await calculator.getByRole('button', { name: 'Save BMR inputs' }).click();
    await expect(calculator).not.toBeVisible();
    await expect(calorieInput).not.toHaveValue('1584');
    await page.getByRole('button', { name: 'Apply BMR: 1584 kcal' }).click();
    await expect(calorieInput).toHaveValue('1584');
    await page.getByRole('textbox', { name: /protein target input/i }).fill('2');
    await expect(calorieInput).toHaveValue('1584');
    await page.getByRole('button', { name: 'Apply macros: 2320 kcal' }).click();
    await expect(calorieInput).toHaveValue('2320');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.goto('/');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('2320 kcal');
    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByTestId('diary-macro-protein')).toContainText('0 / 160g');
    await expect(page.getByTestId('diary-macro-carbs')).toContainText('0 / 240g');
    await expect(page.getByTestId('diary-macro-fat')).toContainText('0 / 80g');
    await expect(page.getByTestId('diary-final-macros')).toHaveCount(0);

    await page.goto('/settings/display');
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.goto('/');
    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByTestId('diary-macro-protein')).toContainText('0 / 160g');
    await expect(page.getByTestId('diary-macro-carbs')).toContainText('0 / 240g');
    await expect(page.getByTestId('diary-macro-fat')).toContainText('0 / 80g');
    await expect(page.getByTestId('diary-final-macros')).toHaveCount(0);
    await page.goto('/settings/goals');
    await expect(calorieInput).not.toHaveAttribute('readonly');
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Grams macro approach' }).click();
    await expect(calorieInput).not.toHaveAttribute('readonly');
    await expect(calculatorButton).toBeEnabled();
    await calorieInput.fill('2100');
    await expect(calorieInput).toHaveValue('2100');
  });

  test('updates weekly diary details for the selected date on web', async ({ page }) => {
    await page.goto('/');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('1000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await page.goto('/');
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('700');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByRole('button', { name: /previous day/i }).click();
    await expect(page.getByText('Yesterday')).toBeVisible();
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('700');
    await page.getByRole('button', { name: /add to diary/i }).click();

    await page.getByRole('button', { name: /show weekly diary summary/i }).click();

    await expect(page.getByLabel('700 kcal average per day')).toBeVisible();

    await page.getByRole('button', { name: /next day/i }).click();
    await expect(page.getByTestId('diary-date-label')).toHaveText('Today');
    await expect(page.getByLabel('700 kcal average per day')).toBeVisible();
  });

  test('keeps the selected past-date target after saving a new target today', async ({ page }) => {
    await page.addInitScript(() => {
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      const formatDate = (date: Date) =>
        `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

      window.localStorage.setItem(
        'calorie-tracker:targets',
        JSON.stringify([
          {
            id: 'past-target',
            calories: 500,
            proteinG: null,
            carbsG: null,
            fatG: null,
            effectiveFrom: formatDate(yesterday),
          },
        ])
      );
    });

    await page.goto('/');
    await expect(page.getByTestId('diary-target-energy')).toHaveText('500 kcal');

    await page.getByText('‹').click();
    await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-target-energy')).toHaveText('500 kcal');

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('1000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByLabel('Calories, protein, carbs, and fat updated')).toBeVisible();

    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('tab', { name: /diary/i }).first().click();
    await expect(page.getByText('Yesterday', { exact: true })).toBeVisible();
    await expect(page.getByTestId('diary-target-energy')).toHaveText('500 kcal');
    await expect(page.getByText('1000 kcal', { exact: true })).toHaveCount(0);
  });
});
