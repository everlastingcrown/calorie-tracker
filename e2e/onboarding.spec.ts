import { test, expect } from '@playwright/test';
import { createHash } from 'crypto';

test.use({ storageState: { cookies: [], origins: [] } });

test.describe('First-run onboarding', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('calorie-tracker:diary-tutorial-completed', '1');
    });
  });
  test('uses the system dark theme on the first paint of a fresh install', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');

    await expect(page.getByLabel('First run onboarding')).toBeVisible();
    await expect(page.getByTestId('onboarding-health-disclaimer-card')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('requires setup before the app, sets an initial target, and does not repeat', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(page.getByLabel('First run onboarding')).toBeVisible();
    await expect(page.getByText('Calorie Tracker', { exact: true })).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
    await expect(page).toHaveURL(/\/setup$/);
    await expect(page.getByText(/Choose your daily target/)).toBeVisible();
    await expect(page.getByText(/Add branded foods for packaged items/)).toBeVisible();
    await expect(page.getByLabel('Health disclaimer', { exact: true })).toBeVisible();
    await expect(page.getByText(/Using the app.*may affect your health/)).toBeVisible();
    await expect(page.getByRole('button', { name: /finish onboarding/i })).toBeDisabled();
    await expect(
      page.getByRole('button', { name: /estimate from body calculator/i })
    ).toBeVisible();
    await expect(
      page.getByRole('textbox', { name: /calculator current weight input/i })
    ).toHaveCount(0);
    await expect(
      page.getByRole('textbox', { name: /onboarding daily calorie target input/i })
    ).toHaveValue('2000');

    await page
      .getByRole('textbox', { name: /onboarding daily calorie target input/i })
      .fill('1800');
    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await expect(page.getByTestId('diary-target-energy')).toHaveText('1800 kcal');
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.localStorage.getItem('calorie-tracker:health-disclaimer-accepted-version')
        )
      )
      .toBe('1');

    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page
      .getByRole('button', {
        name: /tip: press and hold add food for quick actions\. tap to dismiss\./i,
      })
      .click();
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await expect(page.getByRole('button', { name: /select banana, cavendish/i })).toHaveCount(0);
    await page.getByRole('textbox', { name: /search food databases/i }).fill('banana cavendish');
    await expect(
      page.getByRole('button', { name: /select banana, cavendish, peeled, raw/i })
    ).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('First run onboarding')).toHaveCount(0);
    await expect(page.getByTestId('diary-target-energy')).toHaveText('1800 kcal');
  });

  test('accepts and persists the initial target in kJ', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({ units: 'metric', measurementSystem: 'metric', theme: 'system' })
      );
    });
    await page.goto('/');

    const targetInput = page.getByRole('textbox', {
      name: /onboarding daily calorie target input.*kJ/i,
    });
    await expect(targetInput).toHaveValue('8368');
    await targetInput.fill('7531');
    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await expect(page.getByTestId('diary-target-energy')).toHaveText('7531 kJ');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const targets = JSON.parse(
            window.localStorage.getItem('calorie-tracker:targets') ?? '[]'
          );
          return targets.at(-1)?.calories;
        })
      )
      .toBe(1800);
  });

  test('stays on setup until a valid target is entered', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await page.getByRole('textbox', { name: /onboarding daily calorie target input/i }).fill('0');
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await expect(page.getByLabel('First run onboarding')).toBeVisible();
    await expect(page.getByRole('tab')).toHaveCount(0);
  });

  test('estimates maintenance and allows overriding the suggested goal', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          units: 'imperial',
          measurementSystem: 'metric',
          theme: 'dark',
          countryCode: null,
        })
      );
    });
    await page.goto('/');

    await expect(page.getByTestId('onboarding-health-disclaimer-card')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );

    await page.getByRole('button', { name: /estimate from body calculator/i }).click();
    await expect(page.getByTestId('calorie-calculator-disclaimer')).toBeVisible();
    await page.getByRole('button', { name: /i understand calorie calculator disclaimer/i }).click();
    await expect(page.getByRole('button', { name: /hide body calculator/i })).toBeVisible();
    await expect(
      page.getByRole('textbox', { name: /calculator current weight input/i })
    ).toBeVisible();
    await page.getByRole('textbox', { name: /calculator current weight input/i }).fill('80');
    await page.getByRole('textbox', { name: /calculator height centimeters input/i }).fill('180');
    await page.getByRole('textbox', { name: /calculator age input/i }).fill('35');
    await page.getByRole('button', { name: /calculator sex male/i }).click();
    await page.getByRole('button', { name: /calculator goal lose weight/i }).click();
    await page.getByRole('button', { name: /calculate target calories/i }).click();

    await expect(page.getByText('Estimated daily target: 2445 kcal/day')).toBeVisible();
    await expect(page.getByText(/Maintenance 2720 kcal\/day/)).toBeVisible();
    await page
      .getByRole('textbox', { name: /onboarding daily calorie target input/i })
      .fill('2200');
    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await expect(page.getByTestId('diary-target-energy')).toHaveText('2200 kcal');
    await expect
      .poll(() =>
        page.evaluate(() => {
          const targets = JSON.parse(
            window.localStorage.getItem('calorie-tracker:targets') ?? '[]'
          ) as Array<{ calories?: number; maintenanceCalories?: number }>;
          return targets.at(-1);
        })
      )
      .toMatchObject({ calories: 2200, maintenanceCalories: 2720 });
  });

  test('shares the persisted calculator draft with Settings', async ({ page }) => {
    await page.goto('/');

    await page.getByRole('button', { name: /estimate from body calculator/i }).click();
    await expect(page.getByTestId('calorie-calculator-disclaimer')).toBeVisible();
    await page.getByRole('button', { name: /i understand calorie calculator disclaimer/i }).click();
    await page.getByRole('textbox', { name: /calculator current weight input/i }).fill('82');
    await page.getByRole('textbox', { name: /calculator height centimeters input/i }).fill('181');
    await page.getByRole('textbox', { name: /calculator age input/i }).fill('34');
    await page.getByRole('button', { name: /calculator sex male/i }).click();
    await page.getByRole('button', { name: /calculator activity active/i }).click();
    await page.getByRole('button', { name: /calculator goal gain weight/i }).click();
    await page.getByRole('textbox', { name: /calculator weekly rate input/i }).fill('0.25');

    await page.reload();
    await expect(
      page.getByRole('textbox', { name: /calculator current weight input/i })
    ).toHaveCount(0);
    await page.getByRole('button', { name: /estimate from body calculator/i }).click();
    await expect(
      page.getByText('Uses Mifflin-St Jeor. Nothing entered here leaves this device.')
    ).toBeVisible();
    await expect(
      page.getByRole('textbox', { name: /calculator current weight input/i })
    ).toHaveValue('82');
    await expect(page.getByRole('textbox', { name: /calculator age input/i })).toHaveValue('34');
    await page.getByRole('button', { name: /calculate target calories/i }).click();
    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await page.getByRole('button', { name: /finish onboarding/i }).click();

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Goals & targets settings' }).click();
    await page.getByRole('button', { name: /open target calorie calculator/i }).click();
    await expect(
      page.getByRole('textbox', { name: /calculator current weight input/i })
    ).toHaveValue('82');
    await expect(page.getByRole('textbox', { name: /calculator weekly rate input/i })).toHaveValue(
      '0.25'
    );
    await expect(page.getByRole('button', { name: /calculator activity active/i })).toHaveCSS(
      'background-color',
      'rgb(16, 185, 129)'
    );
    await expect(
      page.getByText('Uses Mifflin-St Jeor. Nothing entered here leaves this device.')
    ).toHaveCount(0);
  });

  test('suggests and installs the recommended branded database during setup', async ({ page }) => {
    let releaseDownload: () => void = () => {};
    let releaseCancelledDownload: () => void = () => {};
    const downloadReady = new Promise<void>((resolve) => {
      releaseDownload = resolve;
    });
    const cancelledDownloadReady = new Promise<void>((resolve) => {
      releaseCancelledDownload = resolve;
    });
    let downloadRequests = 0;
    const brandedVersion = {
      versionId: '2.0.0+20260610T000000Z',
      runAt: '2026-06-10T00:00:00.000Z',
      verified: true,
      releaseTag: 'food-seed-v2.0.0-20260610T000000Z',
      assets: { manifest: 'https://example.test/setup.manifest.json' },
    };
    const databasePayload = JSON.stringify({
      foods: [
        {
          id: 'setup-branded-food',
          name: 'Setup Branded Cereal',
          caloriesPer100g: 380,
          proteinPer100g: 8,
          carbsPer100g: 74,
          fatPer100g: 4,
          servingSizeG: 40,
          servingUnit: null,
          servingWeightsG: {},
          barcode: '000000000002',
          source: 'openfoodfacts',
          createdAt: '2026-06-10T00:00:00.000Z',
        },
      ],
    });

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
    await page.route(
      'https://github.com/everlastingcrown/calorie-tracker-data/releases/download/food-seed-index/foods.versions.json',
      async (route) => {
        await route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            schemaVersion: 1,
            updatedAt: brandedVersion.runAt,
            latestVerified: brandedVersion.versionId,
            versions: [brandedVersion],
          }),
        });
      }
    );
    await page.route(
      'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases?per_page=100',
      async (route) => {
        await route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify([
            {
              tag_name: brandedVersion.releaseTag,
              published_at: brandedVersion.runAt,
              assets: [
                {
                  name: 'foods-us.branded.json',
                  size: Buffer.byteLength(databasePayload),
                  digest: `sha256:${createHash('sha256').update(databasePayload).digest('hex')}`,
                  browser_download_url: 'https://example.test/setup-us-branded-foods.json',
                },
              ],
            },
          ]),
        });
      }
    );
    await page.route('https://example.test/setup.manifest.json', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          schemaVersion: 1,
          totals: { brandedSeedCount: 1, brandedSeedCountsByCountry: { us: 1 } },
        }),
      })
    );
    await page.route('https://example.test/setup-us-branded-foods.json', async (route) => {
      downloadRequests += 1;
      await (downloadRequests === 1 ? cancelledDownloadReady : downloadReady);
      await route
        .fulfill({
          contentType: 'application/json',
          body: databasePayload,
        })
        .catch(() => undefined);
    });

    await page.goto('/');

    await expect(page.getByLabel('First run onboarding')).toBeVisible();
    await expect(
      page.getByText(/Download the United States database to search packaged foods/)
    ).toBeVisible();
    await expect(page.getByText(/It adds 1/)).toBeVisible();
    await expect(page.getByText(/and is \d+ B/)).toBeVisible();
    await expect(
      page.getByRole('button', { name: /skip branded database download/i })
    ).toBeVisible();
    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();

    await page
      .getByRole('button', { name: /download united states branded food database now/i })
      .click();

    await expect(page.getByText('Downloading', { exact: true })).toBeVisible();
    await expect(page.getByText('0%', { exact: true })).toBeVisible();
    await expect(page.getByTestId('onboarding-install-progress-off-us')).toBeVisible();
    await expect(page.getByRole('button', { name: /finish onboarding/i })).toBeDisabled();
    await expect(
      page.getByRole('button', { name: /cancel onboarding branded database install/i })
    ).toBeVisible();

    await page.getByRole('button', { name: /cancel onboarding branded database install/i }).click();
    releaseCancelledDownload();
    await expect(page.getByText('Downloading', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /finish onboarding/i })).toBeEnabled();

    await page
      .getByRole('button', { name: /download united states branded food database now/i })
      .click();

    releaseDownload();
    await expect(
      page.getByText('United States branded foods are ready to search offline.')
    ).toBeVisible();
  });
});

test.describe('Health disclaimer version gate', () => {
  test('does not re-prompt after the current version was accepted', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('calorie-tracker:onboarding-completed', '1');
      window.localStorage.setItem('calorie-tracker:health-disclaimer-accepted-version', '1');
    });

    await page.goto('/');

    await expect(page).not.toHaveURL(/\/health-disclaimer$/);
    await expect(page.getByLabel('Health disclaimer update')).toHaveCount(0);
    await expect(page.getByRole('tab')).toHaveCount(3);
  });

  test('requires explicit acceptance when the stored version is stale', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('calorie-tracker:onboarding-completed', '1');
      window.localStorage.setItem('calorie-tracker:health-disclaimer-accepted-version', '0');
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          units: 'imperial',
          measurementSystem: 'metric',
          theme: 'dark',
          countryCode: null,
        })
      );
    });

    await page.goto('/');

    await expect(page).toHaveURL(/\/health-disclaimer$/);
    await expect(page.getByLabel('Health disclaimer update')).toBeVisible();
    await expect(page.getByTestId('health-disclaimer-reprompt-card')).toHaveCSS(
      'background-color',
      'rgb(31, 41, 55)'
    );
    await expect(
      page.getByRole('button', { name: /accept updated health disclaimer/i })
    ).toBeDisabled();

    await page.getByRole('checkbox', { name: /accept health disclaimer/i }).click();
    await page.getByRole('button', { name: /accept updated health disclaimer/i }).click();

    await expect(page).not.toHaveURL(/\/health-disclaimer$/);
    await expect(page.getByRole('tab')).toHaveCount(3);
    await expect
      .poll(() =>
        page.evaluate(() =>
          window.localStorage.getItem('calorie-tracker:health-disclaimer-accepted-version')
        )
      )
      .toBe('1');
  });
});
