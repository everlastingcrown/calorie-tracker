import { test, expect } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

async function reachTarget(page: import('@playwright/test').Page) {
  await page.goto('/');
  await expect(page.getByLabel('Welcome screen')).toBeVisible();
  const welcome = page.getByLabel('Welcome screen');
  await expect(welcome.getByText('Calorie Tracker', { exact: true })).toBeVisible();
  await expect(welcome.getByText('◎', { exact: true })).toHaveCount(0);
  await expect(
    welcome.getByText('Local-first calorie tracking with no account required.')
  ).toBeVisible();
  await page.getByRole('button', { name: /get started/i }).click();
  await expect(page.getByLabel('Daily calorie target screen')).toBeVisible();
}

async function reachDisclaimer(page: import('@playwright/test').Page) {
  await reachTarget(page);
  await page.getByRole('button', { name: /skip for now/i }).click();
  await expect(page.getByLabel('Branded database screen')).toBeVisible();
  await page.getByRole('button', { name: /skip branded database download/i }).click();
  await expect(page.getByLabel('Optional integrations screen')).toBeVisible();
  await page.getByRole('button', { name: /skip for now/i }).click();
  await expect(page.getByLabel('Health disclaimer screen')).toBeVisible();
}

test.describe('First-run onboarding', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('calorie-tracker:diary-tutorial-completed', '1');
    });
  });

  test('keeps Get started responsive when database initialization finishes during a press', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({ countryCode: 'US' })
      );
    });
    let finishManifest: (() => void) | undefined;
    const manifestCanFinish = new Promise<void>((resolve) => {
      finishManifest = resolve;
    });
    let manifestRequested: (() => void) | undefined;
    const manifestStarted = new Promise<void>((resolve) => {
      manifestRequested = resolve;
    });
    await page.route('**/foods.versions.json', async (route) => {
      manifestRequested?.();
      await manifestCanFinish;
      await route.fulfill({ status: 500, body: 'Manifest unavailable' });
    });
    await page.goto('/');
    await expect(page.getByLabel('Welcome screen')).toBeVisible();
    await manifestStarted;
    const start = page.getByRole('button', { name: /get started/i });
    const button = await start.elementHandle();
    const bounds = await start.boundingBox();
    if (!button || !bounds) throw new Error('Welcome button is missing');
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    // Observe the actual setup rerender after the background request, without a sleep.
    await page.evaluate(() => {
      const original = document.querySelector('[aria-label="Welcome screen"]')?.firstChild;
      const observer = new MutationObserver(() => {
        if (document.querySelector('[aria-label="Welcome screen"]')?.firstChild !== original) {
          observer.disconnect();
          document.documentElement.dataset.setupRerendered = 'true';
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    finishManifest?.();
    await expect(page.locator('html')).toHaveAttribute('data-setup-rerendered', 'true');
    await page.mouse.up();
    await expect(page.getByLabel('Daily calorie target screen')).toBeVisible();
  });

  test('warns before skipping an edited target', async ({ page }) => {
    await reachTarget(page);
    const input = page.getByRole('textbox', { name: /onboarding daily calorie target input/i });
    await input.fill('2050');
    await page.getByRole('button', { name: /skip for now/i }).click();
    await expect(page.getByText('You have unsaved changes. Discard them?')).toBeVisible();
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await expect(input).toHaveValue('2050');
    await page.getByRole('button', { name: /skip for now/i }).click();
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByLabel('Branded database screen')).toBeVisible();
  });

  test('shows five focused steps, saves a target, and lands on the diary', async ({ page }) => {
    await reachTarget(page);

    await expect(page.getByLabel(/onboarding progress: step 2 of 5/i)).toBeVisible();
    await expect(page.getByText(/set this later in settings.*goals & targets/i)).toBeVisible();
    const input = page.getByRole('textbox', {
      name: /onboarding daily calorie target input/i,
    });
    await expect(input).toHaveValue('2000');
    await expect(page.getByRole('button', { name: 'Macro approach dropdown' })).toContainText(
      'Grams'
    );
    await expect(page.getByRole('button', { name: 'Macro profile dropdown' })).toContainText(
      'Standard'
    );
    await input.fill('1800');
    await expect(page.getByRole('textbox', { name: 'Protein target input (g)' })).toHaveValue(
      '135'
    );
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await expect(page.getByRole('button', { name: 'Use Percentage macro approach' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use Bodyweight macro approach' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use Grams macro approach' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use None macro approach' })).toBeVisible();
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await expect(page.getByRole('textbox', { name: /protein target input/i })).toHaveValue('135');
    await expect(page.getByRole('textbox', { name: /carbs target input/i })).toHaveValue('180');
    await expect(page.getByRole('textbox', { name: /fat target input/i })).toHaveValue('60');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Accept calorie targets disclaimer and save' }).click();

    await expect(page.getByLabel('Branded database screen')).toBeVisible();
    await expect(page.getByText(/standard database includes common whole foods/i)).toBeVisible();
    await expect(page.getByText(/off-the-shelf foods sold in your country/i)).toBeVisible();
    await expect(page.getByText(/optional, but highly recommended/i)).toBeVisible();
    await expect(page.getByText(/required for barcode scanning/i)).toBeVisible();
    await expect(
      page.getByText(/add other countries anytime in settings.*display & food/i)
    ).toBeVisible();
    const skipDatabase = page.getByRole('button', { name: /skip branded database download/i });
    await expect(skipDatabase).toBeEnabled();
    await skipDatabase.click();

    await expect(page.getByLabel('Optional integrations screen')).toBeVisible();
    await expect(page.getByText('Health Connect', { exact: true })).toBeVisible();
    await expect(page.getByText('Google Drive', { exact: true })).toBeVisible();
    await expect(page.getByText(/connect providers later in settings/i)).toBeVisible();
    await page.getByRole('button', { name: /skip for now/i }).click();

    await expect(page.getByLabel('Health disclaimer screen')).toBeVisible();
    const finish = page.getByRole('button', { name: /finish onboarding/i });
    await expect(finish).toBeDisabled();
    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await expect(finish).toBeEnabled();
    await finish.click();

    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await expect(page.getByTestId('diary-target-energy')).toHaveText('1800 kcal');
    await page.reload();
    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
  });

  test('rejects invalid manual and bodyweight-derived calorie targets', async ({ page }) => {
    await reachTarget(page);
    const input = page.getByRole('textbox', {
      name: /onboarding daily calorie target input/i,
    });
    const continueButton = page.getByRole('button', { name: 'Save', exact: true });

    for (const invalidTarget of ['', 'not-a-number', '0', '-1', '999', '10001']) {
      await input.fill(invalidTarget);
      await expect(page.getByTestId('calorie-target-validation-error')).toContainText(
        '1000 kcal to 10000 kcal'
      );
      await expect(continueButton).toBeDisabled();
    }

    await input.fill('1000');
    await expect(page.getByTestId('calorie-target-validation-error')).toHaveCount(0);
    await expect(continueButton).toBeEnabled();

    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Bodyweight macro approach' }).click();
    await page.getByRole('textbox', { name: /bodyweight in kilograms/i }).fill('20');
    await expect(input).toHaveValue('1000');
    await expect(page.getByRole('button', { name: 'Apply macros: 600 kcal' })).toBeDisabled();
  });

  test('allows every optional setup step to be skipped', async ({ page }) => {
    await reachDisclaimer(page);
    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await expect(page.getByRole('tab')).toHaveCount(3);
  });

  test('resets a new target surface to its default state', async ({ page }) => {
    await reachTarget(page);
    const surface = page.getByTestId('unified-target-calculator');
    const calories = surface.getByRole('textbox', {
      name: /onboarding daily calorie target input/i,
    });
    await calories.fill('1800');
    await surface.getByRole('button', { name: 'Open target calorie calculator' }).click();
    const popup = page.getByTestId('target-calorie-calculator-modal');
    await popup.getByRole('textbox', { name: /calculator age input/i }).fill('35');
    await popup.getByRole('button', { name: 'Close target calorie calculator' }).click();
    await surface.getByRole('button', { name: 'Reset all target changes' }).click();
    await expect(calories).toHaveValue('2000');
    await surface.getByRole('button', { name: 'Open target calorie calculator' }).click();
    await expect(popup.getByRole('textbox', { name: /calculator age input/i })).toHaveValue('');
    await expect(surface.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
  });

  test('derives the calorie target from bodyweight g/kg macros', async ({ page }) => {
    await reachTarget(page);
    const calorieInput = page.getByRole('textbox', {
      name: /onboarding daily calorie target input/i,
    });

    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Bodyweight macro approach' }).click();
    await page.getByRole('textbox', { name: /bodyweight in kilograms/i }).fill('80');
    await expect(calorieInput).not.toHaveValue('2400');
    await page.getByRole('button', { name: 'Apply macros: 2400 kcal' }).click();
    await expect(calorieInput).toHaveValue('2400');
    await expect(calorieInput).not.toHaveAttribute('readonly');
    await expect(
      page.getByRole('button', { name: 'Open target calorie calculator' })
    ).toBeEnabled();

    await page.getByRole('textbox', { name: /protein target input/i }).fill('2');
    await page.getByRole('textbox', { name: /carbs target input/i }).fill('4');
    await page.getByRole('textbox', { name: /fat target input/i }).fill('0.8');
    await expect(calorieInput).toHaveValue('2400');
    await page.getByRole('button', { name: 'Apply macros: 2496 kcal' }).click();
    await expect(calorieInput).toHaveValue('2496');
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Percentage macro approach' }).click();
    await expect(calorieInput).not.toHaveAttribute('readonly');
    await expect(
      page.getByRole('button', { name: 'Open target calorie calculator' })
    ).toBeEnabled();
  });

  test('includes activity when a calorie target comes from macros', async ({ page }) => {
    await reachTarget(page);
    await page.getByRole('button', { name: 'Activity level dropdown' }).click();
    await page.getByRole('button', { name: /calculator activity active/i }).click();
    await page.getByRole('button', { name: 'Macro approach dropdown' }).click();
    await page.getByRole('button', { name: 'Use Bodyweight macro approach' }).click();
    await page.getByRole('textbox', { name: /bodyweight in kilograms/i }).fill('80');
    await page.getByRole('button', { name: 'Apply macros: 2400 kcal' }).click();
    await expect(page.getByTestId('adjusted-calorie-target')).toContainText('4140 kcal/day');
    await expect(page.getByTestId('adjusted-carbs-target')).toContainText('675g');
  });

  test('applies activity to a directly entered calorie target', async ({ page }) => {
    await reachTarget(page);
    await page.getByRole('button', { name: 'Activity level dropdown' }).click();
    await page.getByRole('button', { name: /calculator activity active/i }).click();
    const calories = page.getByRole('textbox', { name: /onboarding daily calorie target input/i });
    await calories.fill('2000');
    await expect(calories).toHaveValue('2000');
    await expect(page.getByTestId('adjusted-calorie-target')).toContainText('3450 kcal/day');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Accept calorie targets disclaimer and save' }).click();
    await expect(page.getByLabel('Branded database screen')).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const targets = JSON.parse(
            window.localStorage.getItem('calorie-tracker:targets') ?? '[]'
          ) as { calories: number }[];
          return targets.at(-1)?.calories;
        })
      )
      .toBe(3450);
  });

  test('defaults the branded database country and allows changing it', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          units: 'imperial',
          measurementSystem: 'metric',
          theme: 'system',
          countryCode: 'US',
        })
      );
    });
    await reachTarget(page);
    await page
      .getByRole('textbox', { name: /onboarding daily calorie target input/i })
      .fill('5000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Accept calorie targets disclaimer and save' }).click();

    await expect(page.getByText('United States', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /change country/i }).click();
    await page.getByRole('button', { name: /use australia food country/i }).click();
    await expect(
      page.getByLabel('Branded database screen').getByText('Australia', { exact: true })
    ).toBeVisible();
  });

  test('locks database navigation during a download and restores it after an error', async ({
    page,
  }) => {
    let releaseDownload: (() => void) | undefined;
    const downloadCanFinish = new Promise<void>((resolve) => {
      releaseDownload = resolve;
    });
    let markDownloadStarted: (() => void) | undefined;
    const downloadStarted = new Promise<void>((resolve) => {
      markDownloadStarted = resolve;
    });

    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          units: 'metric',
          measurementSystem: 'metric',
          theme: 'system',
          countryCode: 'US',
        })
      );
    });
    await page.route(
      'https://github.com/everlastingcrown/calorie-tracker-data/releases/download/food-seed-index/foods.versions.json',
      (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            schemaVersion: 1,
            generatedAt: '2026-09-23T00:00:00.000Z',
            databases: [
              {
                id: 'off-us',
                countryCode: 'US',
                countryName: 'United States',
                version: '2026-09',
                foodCount: 1,
                url: 'https://example.test/onboarding-foods-us.json',
                sha256: 'a'.repeat(64),
                sizeBytes: 100,
              },
            ],
          }),
        })
    );
    await page.route('https://example.test/onboarding-foods-us.json', async (route) => {
      markDownloadStarted?.();
      await downloadCanFinish;
      await route.fulfill({ status: 500, body: 'Download failed' });
    });

    await reachTarget(page);
    await page
      .getByRole('textbox', { name: /onboarding daily calorie target input/i })
      .fill('5000');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Accept calorie targets disclaimer and save' }).click();
    const skipDatabase = page.getByRole('button', { name: /skip branded database download/i });
    await expect(skipDatabase).toBeEnabled();

    await page
      .getByRole('button', { name: /download united states branded food database now/i })
      .click();
    await downloadStarted;

    await expect(page.getByText('Downloading', { exact: true })).toBeVisible();
    await expect(skipDatabase).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);

    releaseDownload?.();
    await expect(page.getByRole('button', { name: /retry download/i })).toBeVisible();
    await expect(skipDatabase).toBeEnabled();
  });

  test('supports dark mode throughout the focused flow', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await reachDisclaimer(page);

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByTestId('onboarding-health-disclaimer-card')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
  });

  test('explains the optional barcode database on a phone after selecting dark theme', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 393, height: 851 });
    await reachDisclaimer(page);
    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await page.getByRole('button', { name: /finish onboarding/i }).click();
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.evaluate(() => {
      window.localStorage.removeItem('calorie-tracker:onboarding-completed');
    });
    await reachTarget(page);
    await page.getByRole('button', { name: /skip for now/i }).click();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByText(/off-the-shelf foods sold in your country/i)).toBeVisible();
    await expect(page.getByText(/optional, but highly recommended/i)).toBeVisible();
    await expect(page.getByText(/required for barcode scanning/i)).toBeVisible();
    await expect(
      page.getByText(/add other countries anytime in settings.*display & food/i)
    ).toBeVisible();
    await page.getByRole('button', { name: /skip branded database download/i }).click();
    await expect(page.getByLabel('Optional integrations screen')).toBeVisible();
  });

  test('uses the calculator result and permits overriding it', async ({ page }) => {
    await reachTarget(page);
    await page.getByRole('button', { name: 'Activity level dropdown' }).click();
    await page.getByRole('button', { name: /calculator activity light/i }).click();
    await page.getByRole('button', { name: 'Goals dropdown' }).click();
    await page.getByRole('button', { name: /calculator goal lose weight/i }).click();
    await page.getByRole('textbox', { name: /calculator weekly rate input/i }).fill('0.5');
    await page.getByRole('button', { name: 'Open target calorie calculator' }).click();
    const popup = page.getByTestId('target-calorie-calculator-modal');
    await expect(
      popup.getByRole('button', { name: /view calorie calculator disclaimer/i })
    ).toHaveCount(0);
    await popup.getByRole('textbox', { name: /calculator current weight input/i }).fill('80');
    await popup.getByRole('textbox', { name: /calculator height centimeters input/i }).fill('180');
    await popup.getByRole('textbox', { name: /calculator age input/i }).fill('36');
    await popup.getByRole('button', { name: /calculator sex male/i }).click();
    await popup.getByRole('button', { name: 'Save BMR inputs' }).click();
    await expect(popup).not.toBeVisible();
    await page.getByRole('button', { name: 'Apply BMR: 1750 kcal' }).click();
    await expect(
      page.getByRole('textbox', { name: /onboarding daily calorie target input/i })
    ).toHaveValue('1750');
    await expect(page.getByTestId('adjusted-calorie-target')).toContainText('1856 kcal/day');
    await page
      .getByRole('textbox', { name: /onboarding daily calorie target input/i })
      .fill('2200');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await page.getByRole('button', { name: 'Accept calorie targets disclaimer and save' }).click();
    await page.getByRole('button', { name: /skip branded database download/i }).click();
    await page.getByRole('button', { name: /skip for now/i }).click();
    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await expect(page.getByTestId('diary-target-energy')).toHaveText('2475 kcal');
  });
});

test('opens the diary guide after first-run onboarding and remembers dismissal', async ({
  page,
}) => {
  await reachDisclaimer(page);
  await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
  await page.getByRole('button', { name: /finish onboarding/i }).click();

  const guide = page.getByTestId('diary-tutorial-overlay');
  await expect(guide).toBeVisible();
  await expect(page.getByText('Add a food', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close diary tutorial' }).click();
  await expect(guide).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('diary-add-food-button')).toBeVisible();
  await expect(guide).toHaveCount(0);
});

test.describe('Health disclaimer version gate', () => {
  test('does not re-prompt after the current version was accepted', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('calorie-tracker:onboarding-completed', '1');
      window.localStorage.setItem('calorie-tracker:health-disclaimer-accepted-version', '1');
    });
    await page.goto('/');
    await expect(page).not.toHaveURL(/\/health-disclaimer$/);
    await expect(page.getByRole('tab')).toHaveCount(3);
  });

  test('requires explicit acceptance when the stored version is stale', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('calorie-tracker:onboarding-completed', '1');
      window.localStorage.setItem('calorie-tracker:health-disclaimer-accepted-version', '0');
    });
    await page.goto('/');

    await expect(page).toHaveURL(/\/health-disclaimer$/);
    const accept = page.getByRole('button', { name: /accept updated health disclaimer/i });
    await expect(accept).toBeDisabled();
    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await accept.click();
    await expect(page).not.toHaveURL(/\/health-disclaimer$/);
  });
});
