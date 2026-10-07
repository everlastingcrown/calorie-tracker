import { expect, test } from '@playwright/test';
import { openQuickAddFromRadial } from './helpers/diaryActions';

function localDate(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

test.describe('Settings preferences', () => {
  for (const theme of ['light', 'dark']) {
    test(`opens the source repository in ${theme} theme without an availability message`, async ({
      page,
    }) => {
      await page.goto('/');
      await page
        .getByRole('tab', { name: /settings/i })
        .first()
        .click();
      await page.getByRole('button', { name: 'Open Display & food settings' }).click();
      await page.getByRole('button', { name: new RegExp(`use ${theme} theme`, 'i') }).click();
      await page.goto('/settings/about');

      const repositoryLink = page.getByRole('link', {
        name: 'Open source repository',
        exact: true,
      });
      await expect(repositoryLink).toBeVisible();
      await expect(repositoryLink).toBeEnabled();
      await expect(
        page.getByText('The repository will be available when the app is released to production.')
      ).toHaveCount(0);
      await page.evaluate(() => {
        window.open = (url) => {
          (window as Window & { openedRepositoryUrl?: string }).openedRepositoryUrl = String(url);
          return null;
        };
      });
      await repositoryLink.click();
      await expect
        .poll(() =>
          page.evaluate(
            () => (window as Window & { openedRepositoryUrl?: string }).openedRepositoryUrl
          )
        )
        .toBe('https://github.com/everlastingcrown/calorie-tracker');
    });
  }

  test('validates and persists automatic meal-type ranges with save feedback', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Diary settings' }).click();

    await page.getByRole('textbox', { name: /meal range 1 start time/i }).fill('06:30');
    await page.getByRole('textbox', { name: /meal range 1 end time/i }).fill('10:30');

    const saveButton = page.getByRole('button', { name: /save automatic meal times/i });
    await expect(page.getByText(/Breakfast and Lunch overlap/i)).toBeVisible();
    await expect(saveButton).toBeDisabled();

    await page.getByRole('textbox', { name: /meal range 1 end time/i }).fill('09:30');
    await expect(page.getByText(/overlap/i)).toHaveCount(0);
    await saveButton.click();
    await expect(page.getByText('Meal times saved.')).toBeVisible();
    await page.reload();

    await expect(page.getByRole('textbox', { name: /meal range 1 start time/i })).toHaveValue(
      '06:30'
    );
    await expect(page.getByRole('textbox', { name: /meal range 1 end time/i })).toHaveValue(
      '09:30'
    );
    await expect(
      page.getByTestId('settings-meal-type-defaults-card').getByText('Breakfast', { exact: true })
    ).toBeVisible();
    await expect(page.getByRole('button', { name: /meal range 1 lunch/i })).toHaveCount(0);

    const expectedMeal = await page.evaluate(() => {
      const now = new Date();
      const localTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (localTime >= '06:30' && localTime < '09:30') return 'Breakfast';
      if (localTime >= '10:00' && localTime < '14:00') return 'Lunch';
      if (localTime >= '17:00' && localTime < '21:00') return 'Dinner';
      return 'Snacks';
    });
    await page.goto('/');
    await openQuickAddFromRadial(page);
    await expect(
      page
        .getByTestId('quick-add-modal-sheet')
        .getByRole('button', { name: new RegExp(`^${expectedMeal}$`, 'i') })
    ).toHaveClass(/bg-emerald-500/);
  });

  test('meal-time settings fit the smallest phone width in another locale', async ({ browser }) => {
    const context = await browser.newContext({
      locale: 'de-DE',
      viewport: { width: 320, height: 640 },
    });
    const page = await context.newPage();
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Diary settings' }).click();

    const card = page.getByTestId('settings-meal-type-defaults-card');
    await expect(card).toBeVisible();
    const cardBox = await card.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(cardBox!.x).toBeGreaterThanOrEqual(0);
    expect(cardBox!.x + cardBox!.width).toBeLessThanOrEqual(320);
    await expect(page.getByRole('button', { name: /save automatic meal times/i })).toBeEnabled();

    await context.close();
  });

  test('navigates from the Settings index to every focused section', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();

    await expect(page.getByText('File backup, restore, and Google Drive')).toBeVisible();
    await expect(page.getByText('Health Connect and connected services')).toBeVisible();
    await expect(page.getByText(/Apple Health|OneDrive/)).toHaveCount(0);

    const sections = [
      ['Display & food', /units and appearance/i],
      ['Goals & targets', /daily calorie.*macro targets/i],
      ['Diary', /visible categories/i],
      ['Sync & backup', /file backup/i],
      ['Integrations', /health connect/i],
      ['About, privacy & data', /privacy policy/i],
    ] as const;

    for (const [section, content] of sections) {
      await page.getByRole('button', { name: 'Open ' + section + ' settings' }).click();
      await expect(
        page.getByTestId('settings-screen').getByText(section, { exact: true }).first()
      ).toBeVisible();
      await expect(page.getByTestId('settings-screen').getByText(content).first()).toBeVisible();
      await page.getByRole('button', { name: /back to settings/i }).click();
    }

    await expect(page.getByRole('textbox')).toHaveCount(0);
  });

  test('disables saving calorie targets outside the healthy range', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();

    const input = page.getByRole('textbox', { name: /daily calorie target input/i });
    const saveButton = page.getByRole('button', { name: 'Save', exact: true });
    for (const invalidTarget of ['', 'not-a-number', '0', '-1', '999', '10001']) {
      await input.fill(invalidTarget);
      await expect(page.getByTestId('calorie-target-validation-error')).toContainText(
        '1000 kcal to 10000 kcal'
      );
      await expect(saveButton).toBeDisabled();
    }

    await input.fill('10000');
    await expect(page.getByTestId('calorie-target-validation-error')).toHaveCount(0);
    await expect(saveButton).toBeEnabled();
  });

  test('only enables saving goal settings with pending changes', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();

    const input = page.getByRole('textbox', { name: /daily calorie target input/i });
    const saveButton = page.getByRole('button', { name: 'Save', exact: true });
    await input.fill('2000');
    await saveButton.click();
    await expect(saveButton).toBeDisabled();
    await expect(saveButton).toHaveAttribute('aria-disabled', 'true');
    await expect(saveButton).toHaveCSS('opacity', '0.5');
    await expect(saveButton).toHaveCSS('cursor', 'not-allowed');

    await input.fill('2100');
    await expect(saveButton).toBeEnabled();
    await input.fill('2000');
    await expect(saveButton).toBeDisabled();
    await input.fill('2100');
    await saveButton.click();
    await expect(saveButton).toBeDisabled();
    await page.reload();
    await expect(input).toHaveValue('2100');
    await expect(saveButton).toBeDisabled();

    await page.goto('/settings/display');
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.goto('/settings/goals');
    await expect(saveButton).toBeDisabled();
    await expect(saveButton).toHaveCSS('opacity', '0.5');
  });

  test('resets every pending target input without persisting it', async ({ page }) => {
    await page.goto('/settings/goals');
    const surface = page.getByTestId('unified-target-calculator');
    const calories = surface.getByRole('textbox', { name: /daily calorie target input/i });
    await calories.fill('2000');
    await surface.getByRole('button', { name: 'Open target calorie calculator' }).click();
    const dialog = page.getByTestId('target-calorie-calculator-modal');
    const age = dialog.getByRole('textbox', { name: /calculator age input/i });
    await age.fill('35');
    await dialog.getByRole('button', { name: 'Close target calorie calculator' }).click();
    await surface.getByRole('button', { name: 'Activity level dropdown' }).click();
    await surface.getByRole('button', { name: /calculator activity active/i }).click();
    await expect(calories).toHaveValue('2000');
    await surface.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await surface.getByRole('button', { name: 'Use Grams macro approach' }).click();
    await surface.getByRole('button', { name: 'Reset all target changes' }).click();
    await expect(calories).toHaveValue('2000');
    await surface.getByRole('button', { name: 'Open target calorie calculator' }).click();
    await expect(age).toHaveValue('');
    await dialog.getByRole('button', { name: 'Close target calorie calculator' }).click();
    await expect(surface.getByRole('button', { name: 'Activity level dropdown' })).toContainText(
      'None'
    );
    await expect(surface.getByRole('button', { name: 'Macro approach dropdown' })).toContainText(
      'Grams'
    );
    await expect(surface.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
    expect(
      await page.evaluate(() =>
        window.localStorage.getItem('calorie-tracker:calorieTargetCalculatorDraft')
      )
    ).toBeNull();
  });

  test('shows exercise adjustments in a separate card below the goal card', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 } });
    const page = await context.newPage();
    await page.goto('/settings/goals');

    const goalCard = page.getByTestId('settings-target-card');
    const exerciseCard = page.getByTestId('settings-exercise-target-card');
    await expect(exerciseCard.getByText('Exercise target adjustment')).toBeVisible();
    await expect(
      exerciseCard.getByText('Changes apply immediately.', { exact: false })
    ).toBeVisible();
    await expect(exerciseCard.getByText(/manual exercise always counts/i)).toBeVisible();
    await expect(
      exerciseCard.getByText(/apply positive offsets from health integration entries only/i)
    ).toBeVisible();
    await expect(
      exerciseCard.getByText(/apply negative offsets from health integration entries only/i)
    ).toBeVisible();
    await expect(goalCard.getByRole('switch')).toHaveCount(0);
    await expect(exerciseCard.getByRole('switch')).toHaveCount(2);

    const goalBox = await goalCard.boundingBox();
    const exerciseBox = await exerciseCard.boundingBox();
    expect(goalBox).not.toBeNull();
    expect(exerciseBox).not.toBeNull();
    expect(exerciseBox!.y).toBeGreaterThanOrEqual(goalBox!.y + goalBox!.height);
    expect(exerciseBox!.x).toBeGreaterThanOrEqual(0);
    expect(exerciseBox!.x + exerciseBox!.width).toBeLessThanOrEqual(320);

    const increaseToggle = exerciseCard.getByRole('switch', {
      name: /increase calorie target for positive exercise offsets/i,
    });
    await increaseToggle.uncheck();
    await page.reload();
    await expect(increaseToggle).not.toBeChecked();

    await page.goto('/settings/display');
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.goto('/settings/goals');
    await expect(exerciseCard.getByText('Exercise target adjustment')).toBeVisible();
    await expect(exerciseCard.getByRole('switch')).toHaveCount(2);
    await context.close();
  });

  test('saves calorie and macro goals together from the bottom of the Goals card', async ({
    page,
  }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();

    const increaseToggle = page.getByRole('switch', {
      name: /increase calorie target for positive exercise offsets/i,
    });
    const reductionToggle = page.getByRole('switch', {
      name: /reduce calorie target for negative exercise offsets/i,
    });
    await expect(increaseToggle).toBeChecked();
    await expect(reductionToggle).toBeChecked();
    await increaseToggle.uncheck();
    await reductionToggle.uncheck();
    await expect(increaseToggle).not.toBeChecked();
    await expect(reductionToggle).not.toBeChecked();
    await expect(
      page.getByText(/apply negative offsets from health integration entries only/i)
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole('switch', {
        name: /increase calorie target for positive exercise offsets/i,
      })
    ).not.toBeChecked();
    await expect(
      page.getByRole('switch', {
        name: /reduce calorie target for negative exercise offsets/i,
      })
    ).not.toBeChecked();

    const calorieInput = page.getByRole('textbox', { name: /daily calorie target input/i });
    const proteinInput = page.getByRole('textbox', { name: /protein target input/i });
    const carbsInput = page.getByRole('textbox', { name: /carbs target input/i });
    const fatInput = page.getByRole('textbox', { name: /fat target input/i });
    const calculatorTrigger = page.getByRole('button', {
      name: 'Open target calorie calculator',
    });
    const saveButton = page.getByRole('button', { name: 'Save', exact: true });

    await expect(page.getByRole('textbox', { name: 'Protein target input (g)' })).toHaveValue(
      '150'
    );
    await page.getByRole('button', { name: 'Macro profile dropdown' }).click();
    for (const profile of ['High carb', 'High protein', 'Low carb', 'Low fat', 'Keto', 'Custom']) {
      await expect(
        page.getByRole('button', { name: 'Use ' + profile + ' macro profile' })
      ).toBeVisible();
    }

    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    for (const approach of ['Grams', 'Percentage', 'Bodyweight', 'None']) {
      await expect(
        page.getByRole('button', { name: 'Use ' + approach + ' macro approach' })
      ).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Use None macro profile' })).toHaveCount(0);

    const saveBox = await saveButton.boundingBox();
    expect(saveBox).not.toBeNull();
    for (const field of [calorieInput, proteinInput, carbsInput, fatInput]) {
      const fieldBox = await field.boundingBox();
      expect(fieldBox).not.toBeNull();
      expect(saveBox!.y).toBeGreaterThan(fieldBox!.y);
    }
    const calculatorBox = await calculatorTrigger.boundingBox();
    const calorieBox = await calorieInput.boundingBox();
    expect(calculatorBox).not.toBeNull();
    expect(calorieBox).not.toBeNull();
    expect(calculatorBox!.y).toBeGreaterThanOrEqual(calorieBox!.y + calorieBox!.height);
    await expect(
      page.getByRole('textbox', { name: /calculator current weight input/i })
    ).toHaveCount(0);

    await page.getByRole('button', { name: 'Use None macro approach' }).click();
    await expect(page.getByRole('textbox', { name: /protein target input/i })).toHaveCount(0);
    await calorieInput.fill('2100');

    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Percentage macro approach' }).click();
    await page.getByRole('button', { name: 'Macro profile dropdown' }).click();
    await page.getByRole('button', { name: 'Use High protein macro profile' }).click();
    await expect(proteinInput).toHaveValue('40');
    await expect(carbsInput).toHaveValue('30');
    await expect(fatInput).toHaveValue('30');
    await page.getByRole('button', { name: 'Macro profile dropdown' }).click();
    await page.getByRole('button', { name: 'Use Standard macro profile' }).click();
    await expect(proteinInput).toHaveValue('30');
    await expect(carbsInput).toHaveValue('40');
    await expect(fatInput).toHaveValue('30');
    await proteinInput.fill('28');
    await carbsInput.fill('42');
    await fatInput.fill('30');
    await calorieInput.fill('2000');
    await expect(proteinInput).toHaveValue('28');
    await expect(carbsInput).toHaveValue('42');
    await expect(fatInput).toHaveValue('30');
    await saveButton.click();

    await expect(page.getByLabel('Calories, protein, carbs, and fat updated')).toBeVisible();
    await expect(page.getByText(/Current goal:/i)).toHaveCount(0);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const targets = JSON.parse(
            window.localStorage.getItem('calorie-tracker:targets') ?? '[]'
          ) as {
            calories: number;
            macroApproach: string;
            macroTargetMode: string;
            proteinG: number | null;
            carbsG: number | null;
            fatG: number | null;
            proteinPercent: number | null;
          }[];
          const savedTarget = targets.at(-1);
          return savedTarget
            ? [
                savedTarget.calories,
                savedTarget.macroApproach,
                savedTarget.macroTargetMode,
                savedTarget.proteinG,
                savedTarget.carbsG,
                savedTarget.fatG,
                savedTarget.proteinPercent,
              ]
            : null;
        })
      )
      .toEqual([2000, 'percentage', 'percentage', 140, 210, 66.67, 28]);

    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Grams macro approach' }).click();
    await expect(proteinInput).toHaveValue('140');
    await expect(carbsInput).toHaveValue('210');
    await expect(fatInput).toHaveValue('66.67');
    await proteinInput.fill('150');
    await carbsInput.fill('225');
    await fatInput.fill('70');
    await expect(calorieInput).toHaveValue('2000');
    await page.getByRole('button', { name: 'Apply macros: 2130 kcal' }).click();
    await expect(calorieInput).toHaveValue('2130');
    await saveButton.click();

    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Protein target input (g)' })).toHaveValue(
      '150'
    );
    await expect(page.getByText(/Current goal:/i)).toHaveCount(0);

    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use None macro approach' }).click();
    await expect(page.getByRole('textbox', { name: /protein target input/i })).toHaveCount(0);
    await saveButton.click();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const targets = JSON.parse(
            window.localStorage.getItem('calorie-tracker:targets') ?? '[]'
          ) as {
            macroApproach: string;
            macroProfile: string;
            proteinG: number | null;
            carbsG: number | null;
            fatG: number | null;
          }[];
          const savedTarget = targets.at(-1);
          return savedTarget
            ? [
                savedTarget.macroApproach,
                savedTarget.macroProfile,
                savedTarget.proteinG,
                savedTarget.carbsG,
                savedTarget.fatG,
              ]
            : null;
        })
      )
      .toEqual(['none', 'custom', null, null, null]);
  });

  test('persists bodyweight macros and keeps keto carbs fixed at 35 g', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();

    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');

    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Bodyweight macro approach' }).click();
    await page.getByRole('textbox', { name: /bodyweight in kilograms/i }).fill('80');
    await expect(page.getByRole('textbox', { name: /daily calorie target input/i })).toHaveValue(
      '2000'
    );
    await page.getByRole('button', { name: 'Apply macros: 2400 kcal' }).click();
    await page.getByRole('textbox', { name: /protein target input/i }).fill('2.225');
    await page.getByRole('textbox', { name: /carbs target input/i }).fill('3.125');
    await page.getByRole('textbox', { name: /fat target input/i }).fill('0.875');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await page.reload();
    await expect(page.getByRole('textbox', { name: /bodyweight in kilograms/i })).toHaveValue('80');
    await expect(page.getByRole('textbox', { name: /protein target input/i })).toHaveValue('2.225');
    await expect(page.getByRole('textbox', { name: /carbs target input/i })).toHaveValue('3.125');
    await expect(page.getByRole('textbox', { name: /fat target input/i })).toHaveValue('0.875');

    await expect(
      page.getByRole('button', { name: 'Open target calorie calculator' })
    ).toBeEnabled();

    await page.getByRole('button', { name: 'Macro profile dropdown' }).click();
    await page.getByRole('button', { name: 'Use Keto macro profile' }).click();

    await expect(page.getByRole('textbox', { name: /daily calorie target input/i })).toHaveValue(
      '2400'
    );
    await page.getByRole('button', { name: 'Apply macros: 2020 kcal' }).click();
    await expect(page.getByRole('textbox', { name: /daily calorie target input/i })).toHaveValue(
      '2020'
    );

    await expect(page.getByText('Carbs (g/day)')).toBeVisible();
    await expect(page.getByRole('textbox', { name: /protein target input/i })).toHaveValue('1.6');
    await expect(page.getByRole('textbox', { name: /carbs target input/i })).toHaveValue('35');
    await expect(page.getByRole('textbox', { name: /carbs target input/i })).toHaveAttribute(
      'readonly'
    );
    await expect(page.getByRole('textbox', { name: /fat target input/i })).toHaveValue('1.9');
    await expect(page.getByTestId('adjusted-protein-target')).toContainText('128g');
    await expect(page.getByTestId('adjusted-carbs-target')).toContainText('35g');
    await expect(page.getByTestId('adjusted-fat-target')).toContainText('152g');

    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const targets = JSON.parse(
            window.localStorage.getItem('calorie-tracker:targets') ?? '[]'
          ) as {
            macroApproach?: string;
            bodyWeightKg?: number;
            macroProfile?: string;
            carbsG?: number;
          }[];
          const target = targets.at(-1);
          return target
            ? [target.macroApproach, target.bodyWeightKg, target.macroProfile, target.carbsG]
            : null;
        })
      )
      .toEqual(['bodyweight', 80, 'keto', 35]);

    await page.reload();
    await expect(page.getByRole('textbox', { name: /bodyweight in kilograms/i })).toHaveValue('80');
    await expect(page.getByRole('textbox', { name: /carbs target input/i })).toHaveValue('35');
    await expect(page.getByTestId('adjusted-carbs-target')).toContainText('35g');
  });

  test('round-trips a kJ target across a unit switch', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use kJ units/i }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();

    const targetInput = page.getByRole('textbox', { name: /daily calorie target input.*kJ/i });
    await expect(targetInput).toHaveValue('8368');
    await targetInput.fill('8786');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect
      .poll(() =>
        page.evaluate(() => {
          const targets = JSON.parse(
            window.localStorage.getItem('calorie-tracker:targets') ?? '[]'
          );
          return targets.at(-1)?.calories;
        })
      )
      .toBe(2100);
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await expect(
      page.getByRole('textbox', { name: /daily calorie target input.*kJ/i })
    ).toHaveValue('8786');

    await page.getByRole('textbox', { name: /daily calorie target input.*kJ/i }).fill('9000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use cal units/i }).click();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await expect(
      page.getByRole('textbox', { name: /daily calorie target input.*kcal/i })
    ).toHaveValue('2151');
  });

  test('persists unit and theme preferences after reload', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();

    await page.getByRole('textbox', { name: /daily calorie target input/i }).fill('2000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByLabel('Calories, protein, carbs, and fat updated')).toBeVisible();
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });
    await page.getByRole('button', { name: /use kJ units/i }).click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.getByRole('button', { name: /^food country dropdown$/i }).click();
    await page.getByRole('button', { name: /use Australia food country/i }).click();
    await expect(page.getByRole('textbox', { name: /usda api key input/i })).toHaveCount(0);
    await expect(page.getByTestId('settings-screen')).toHaveCSS(
      'background-color',
      'rgb(17, 24, 39)'
    );

    await page.goto('/');
    await expect(page.getByTestId('diary-screen')).toHaveCSS('background-color', 'rgb(17, 24, 39)');
    await page.getByRole('button', { name: /show weekly diary summary/i }).click();
    await expect(page.getByTestId('diary-weekly-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByTestId('diary-macro-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );

    await openQuickAddFromRadial(page);
    await expect(page.getByTestId('quick-add-modal-sheet')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await expect(page.getByText('Energy (kJ)')).toBeVisible();
    await page.getByRole('textbox', { name: /calories input/i }).fill('4184');
    await page.getByRole('textbox', { name: /label input/i }).fill('metric unit snack');
    await page.getByRole('button', { name: /add to diary/i }).click();
    await expect(page.getByText('metric unit snack')).toBeVisible();
    await expect(page.getByText('4184 kJ').first()).toBeVisible();

    await page
      .getByRole('tab', { name: /history/i })
      .first()
      .click();
    await expect(page.getByTestId('history-screen')).toHaveCSS(
      'background-color',
      'rgb(17, 24, 39)'
    );
    await expect(page.getByTestId('history-trend-card')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await page.getByRole('button', { name: 'Month', exact: true }).click();
    await expect(page.getByTestId('month-nutrition-card')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await expect(page.getByTestId('history-selected-month-label')).toBeVisible();

    await page.reload();
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();

    await expect(page.getByRole('button', { name: /^food country dropdown$/i })).toContainText(
      'Australia'
    );
    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await expect(
      page.getByRole('textbox', { name: /daily calorie target input.*kJ/i })
    ).toHaveValue('8368');
    const stored = await page.evaluate(() =>
      window.localStorage.getItem('calorie-tracker:app-preferences')
    );
    expect(JSON.parse(stored ?? '{}')).toEqual({
      datasetUpdateStrategy: 'notify',
      inAppNotificationsEnabled: true,
      units: 'metric',
      measurementSystem: 'metric',
      theme: 'dark',
      calorieSummaryMode: 'target',
      countryCode: 'AU',
      foodSeedVersionId: null,
      collapsedDiarySections: ['saved_meals'],
      hiddenDiarySections: [],
      showEatAgainSuggestions: true,
      increaseTargetForPositiveExercise: true,
      reduceTargetForNegativeExercise: true,
      mealReminderEnabled: false,
      mealReminderTime: '20:00',
      preferredHealthSource: null,
      mealTypeTimeBuckets: [
        { startTime: '00:00', endTime: '10:00', mealType: 'breakfast' },
        { startTime: '10:00', endTime: '14:00', mealType: 'lunch' },
        { startTime: '17:00', endTime: '21:00', mealType: 'dinner' },
      ],
    });
    expect(
      await page.evaluate(() => window.localStorage.getItem('calorie-tracker:usda-api-key'))
    ).toBeNull();
  });

  test('persists diary category and Eat Again visibility', async ({ page }) => {
    await page.addInitScript(
      ({ previousDate }) => {
        window.localStorage.setItem(
          'calorie-tracker:foods',
          JSON.stringify([
            {
              id: 'settings-repeat-oats',
              name: 'Settings Repeat Oats',
              caloriesPer100g: 180,
              proteinPer100g: 6,
              carbsPer100g: 30,
              fatPer100g: 4,
              servingSizeG: 100,
              servingQuantity: 100,
              servingUnit: 'g',
              barcode: null,
              source: 'user',
              createdAt: `${previousDate}T07:00:00.000Z`,
            },
          ])
        );
        window.localStorage.setItem(
          'calorie-tracker:diary-entries',
          JSON.stringify([
            {
              id: 'settings-repeat-entry',
              foodId: 'settings-repeat-oats',
              date: previousDate,
              mealType: 'breakfast',
              quantityG: 100,
              servingQuantity: 100,
              servingUnit: 'g',
              createdAt: `${previousDate}T07:30:00.000Z`,
            },
          ])
        );
      },
      { previousDate: localDate(-1) }
    );
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Diary settings' }).click();

    for (const label of [
      'Saved Meals',
      'Quick Add',
      'Breakfast',
      'Lunch',
      'Dinner',
      'Snacks',
      'Exercise',
    ]) {
      await expect(page.getByLabel(`Show ${label} in diary`)).toBeChecked();
    }
    await page.getByLabel('Show Saved Meals in diary').click();
    await page.getByLabel('Show Quick Add in diary').click();
    await page.getByLabel('Show Lunch in diary').click();
    await page.getByLabel('Show Exercise in diary').click();
    await page.getByLabel('Show Eat Again suggestions').click();

    await page.goto('/');
    await expect(page.getByTestId('meal-section-lunch')).toHaveCount(0);
    await expect(page.getByTestId('exercise-section')).toHaveCount(0);
    await expect(page.getByTestId('quick-add-saved-meals-category')).toHaveCount(0);
    await expect(page.getByTestId('quick-add-food-strip')).toHaveCount(0);
    await expect(page.getByLabel('Repeat this meal')).toHaveCount(0);

    const addButton = page.getByRole('button', { name: /add food to diary/i });
    const addBox = await addButton.boundingBox();
    expect(addBox).not.toBeNull();
    await page.mouse.move(addBox!.x + addBox!.width / 2, addBox!.y + addBox!.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(450);
    await expect(page.getByRole('button', { name: /^quick add calories$/i })).toHaveCount(0);
    const radialTemplates = page.getByRole('button', { name: /^saved meals$/i });
    await expect(radialTemplates).toBeVisible();
    const radialTemplatesBox = await radialTemplates.boundingBox();
    expect(radialTemplatesBox).not.toBeNull();
    await page.mouse.move(
      radialTemplatesBox!.x + radialTemplatesBox!.width / 2,
      radialTemplatesBox!.y + radialTemplatesBox!.height / 2
    );
    await page.mouse.up();
    await expect(page.getByRole('dialog').getByText('Saved Meals', { exact: true })).toBeVisible();
    await page.getByRole('dialog').getByText('Close', { exact: true }).click();

    await page.getByLabel('More actions for Breakfast').click();
    await expect(page.getByLabel('Quick add calories to Breakfast')).toHaveCount(0);
    await expect(page.getByLabel('Breakfast templates')).toBeVisible();
    await page.getByLabel('Breakfast templates').click();
    await expect(page.getByRole('dialog').getByText('Breakfast Templates')).toBeVisible();
    await page.getByRole('dialog').getByText('Close', { exact: true }).click();
    await page.reload();
    await expect(page.getByTestId('meal-section-lunch')).toHaveCount(0);
    await expect(page.getByTestId('exercise-section')).toHaveCount(0);
    await expect(page.getByTestId('quick-add-saved-meals-category')).toHaveCount(0);
    await expect(page.getByTestId('quick-add-food-strip')).toHaveCount(0);
    await expect(page.getByLabel('Repeat this meal')).toHaveCount(0);

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Diary settings' }).click();
    await expect(page.getByLabel('Show Lunch in diary')).not.toBeChecked();
    await expect(page.getByLabel('Show Exercise in diary')).not.toBeChecked();
    await expect(page.getByLabel('Show Saved Meals in diary')).not.toBeChecked();
    await expect(page.getByLabel('Show Quick Add in diary')).not.toBeChecked();
    await expect(page.getByLabel('Show Eat Again suggestions')).not.toBeChecked();
    await page.getByLabel('Show Saved Meals in diary').click();
    await page.getByLabel('Show Quick Add in diary').click();
    await page.getByLabel('Show Lunch in diary').click();
    await page.getByLabel('Show Exercise in diary').click();
    await page.getByLabel('Show Eat Again suggestions').click();
    await page.goto('/');

    await expect(page.getByTestId('meal-section-lunch')).toBeVisible();
    await expect(page.getByTestId('exercise-section')).toBeVisible();
    await expect(page.getByTestId('quick-add-saved-meals-category')).toBeVisible();
    await expect(page.getByTestId('quick-add-food-strip')).toBeVisible();
    await expect(page.getByLabel('Repeat this meal')).toBeVisible();
  });

  test('shows all supported food countries by name', async ({ page }) => {
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();

    await page.getByRole('button', { name: /^food country dropdown$/i }).click();
    await page.getByRole('button', { name: /use Japan food country/i }).click();

    const stored = await page.evaluate(() =>
      window.localStorage.getItem('calorie-tracker:app-preferences')
    );
    expect(JSON.parse(stored ?? '{}').countryCode).toBe('JP');
    await expect(page.getByRole('button', { name: /^food country dropdown$/i })).toContainText(
      'Japan'
    );

    await page.getByRole('button', { name: /^food country dropdown$/i }).click();
    await expect(
      page.getByRole('button', { name: /use United Kingdom food country/i })
    ).toBeVisible();
  });

  test('confirms before clearing diary data', async ({ page }) => {
    await page.goto('/');
    await openQuickAddFromRadial(page);
    await page.getByRole('textbox', { name: /calories input/i }).fill('350');
    await page.getByRole('textbox', { name: /label input/i }).fill('clearing test snack');
    await page.getByRole('button', { name: /add to diary/i }).click();
    await expect(page.getByText('clearing test snack')).toBeVisible();
    await expect(page.getByText('350 kcal').first()).toBeVisible();

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open About, privacy & data settings' }).click();

    page.on('dialog', async (dialog) => {
      await dialog.accept();
    });
    await page.getByRole('button', { name: /clear all diary data/i }).click();

    await page.goto('/');
    await expect(page.getByText('clearing test snack')).toHaveCount(0);
    await expect(page.getByText(/No entries yet/).first()).toBeVisible();
  });

  test('uses the device dark theme when System theme is selected', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();

    await page.getByRole('button', { name: /use light theme/i }).click();
    await expect(page.getByRole('button', { name: /use system theme/i })).toContainText(
      'System (Dark)'
    );
    await page.getByRole('button', { name: /use system theme/i }).click();
    await expect(page.getByRole('button', { name: /use system theme/i })).toContainText(
      'System (Dark)'
    );

    await page.emulateMedia({ colorScheme: 'light' });
    await expect(page.getByRole('button', { name: /use system theme/i })).toContainText(
      'System (Light)'
    );
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.getByRole('button', { name: /use system theme/i })).toContainText(
      'System (Dark)'
    );

    await page.getByRole('button', { name: /open data sources/i }).click();
    await expect(page.getByTestId('data-sources-screen')).toHaveCSS(
      'background-color',
      'rgb(17, 24, 39)'
    );
    await page.getByRole('button', { name: /back to settings/i }).click();

    await page.goto('/');
    await expect(page.getByTestId('diary-screen')).toHaveCSS('background-color', 'rgb(17, 24, 39)');
    await page.getByRole('button', { name: /show weekly diary summary/i }).click();
    await expect(page.getByTestId('diary-weekly-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await page.getByRole('button', { name: /show macros diary summary/i }).click();
    await expect(page.getByTestId('diary-macro-details')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
  });
});

test('rapid settings taps create one history entry and work again after Back', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('tab', { name: /settings/i })
    .first()
    .click();
  const sections = [
    ['Display & food', 'display'],
    ['Goals & targets', 'goals'],
    ['Diary', 'diary'],
    ['Sync & backup', 'sync'],
    ['Integrations', 'integrations'],
    ['Help & guides', 'help'],
    ['About, privacy & data', 'about'],
  ];
  for (const [label, route] of sections) {
    const button = page.getByRole('button', { name: `Open ${label} settings` });
    await button.evaluate((element: HTMLElement) => {
      for (let i = 0; i < 5; i++) element.click();
    });
    await expect(page).toHaveURL(new RegExp(`/settings/${route}$`));
    await page.goBack();
    await expect(page.getByTestId('settings-index-screen')).toBeVisible();
    await button.click();
    await expect(page).toHaveURL(new RegExp(`/settings/${route}$`));
    await page.goBack();
    await expect(page.getByTestId('settings-index-screen')).toBeVisible();
  }
  await page.getByRole('button', { name: 'Open Display & food settings' }).click();
  await page.getByRole('button', { name: /use dark theme/i }).click();
  const sources = page.getByRole('button', { name: /open data sources and databases/i });
  await sources.evaluate((element: HTMLElement) => {
    for (let i = 0; i < 5; i++) element.click();
  });
  await expect(page.getByTestId('data-sources-screen')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/settings\/display$/);
  await sources.click();
  await expect(page.getByTestId('data-sources-screen')).toBeVisible();
});

test('help settings links ignore rapid taps and reopen after Back', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('tab', { name: /settings/i })
    .first()
    .click();
  await page.getByRole('button', { name: 'Open Help & guides settings' }).click();
  await page.getByRole('button', { name: 'Expand Goals & insights help' }).click();
  const link = page.getByRole('link', { name: 'Open target settings' });
  await link.evaluate((element: HTMLElement) => {
    for (let i = 0; i < 5; i++) element.click();
  });
  await expect(page).toHaveURL(/\/settings\/goals$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/settings\/help$/);
  await link.click();
  await expect(page).toHaveURL(/\/settings\/goals$/);
});
