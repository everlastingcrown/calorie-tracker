import { expect, test } from '@playwright/test';
import { createHash } from 'crypto';
import { gzipSync } from 'zlib';

test.describe('Data sources attribution', () => {
  for (const [strategy, enabled] of [
    ['notify', true],
    ['manual', true],
    ['auto', true],
    ['auto', false],
  ] as const) {
    test(`installs verified seeds with strategy=${strategy}, notifications=${enabled} and persists an older pin`, async ({
      page,
    }) => {
      let releaseDownload: () => void = () => {};
      const downloadReady = new Promise<void>((resolve) => {
        releaseDownload = resolve;
      });
      const latestVersionId = '2.1.0+20260720T080000Z';
      const olderVersionId = '2.0.0+20260719T091437Z';
      const version = (versionId: string, semver: string, runAt: string, sha256: string) => ({
        versionId,
        semver,
        compatibility: 'compatible',
        runAt,
        verified: true,
        releaseTag: `food-seed-v${semver}-${runAt.replace(/[-:.]/g, '').replace('000Z', 'Z')}`,
        compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
        assets: {
          generic: `https://example.test/${versionId}.seed.json.gz`,
          brandedTemplate: 'https://example.test/foods-{country}.json.gz',
          manifest: `https://example.test/${versionId}.manifest.json`,
          sha256,
        },
      });
      const seedFood = (id: string, name: string, caloriesPer100g = 100) => ({
        id,
        name,
        caloriesPer100g,
        proteinPer100g: 4,
        carbsPer100g: 16,
        fatPer100g: 2,
        servingSizeG: 100,
        barcode: null,
        source: 'usda',
        createdAt: '2026-07-20T08:00:00.000Z',
      });
      const assets = new Map([
        [
          latestVersionId,
          gzipSync(JSON.stringify([seedFood('referenced-seed', 'Referenced seed food', 250)])),
        ],
        [
          olderVersionId,
          gzipSync(JSON.stringify([seedFood('referenced-seed', 'Referenced seed food')])),
        ],
      ]);
      const latest = version(
        latestVersionId,
        '2.1.0',
        '2026-07-20T08:00:00.000Z',
        createHash('sha256').update(assets.get(latestVersionId)!).digest('hex')
      );
      const older = version(
        olderVersionId,
        '2.0.0',
        '2026-07-19T09:14:37.000Z',
        createHash('sha256').update(assets.get(olderVersionId)!).digest('hex')
      );

      await page.route(
        'https://github.com/everlastingcrown/calorie-tracker-data/releases/download/food-seed-index/foods.versions.json',
        (route) =>
          route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify({
              schemaVersion: 1,
              updatedAt: latest.runAt,
              latestVerified: latestVersionId,
              versions: [latest, older, { ...latest, versionId: 'unverified', verified: false }],
            }),
          })
      );
      await page.route(
        'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases?per_page=100',
        (route) =>
          route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify([
              { tag_name: latest.releaseTag, published_at: null, assets: [] },
              { tag_name: older.releaseTag, published_at: null, assets: [] },
            ]),
          })
      );
      await page.route(/https:\/\/example\.test\/(.+)\.manifest\.json/, (route) => {
        const versionId = route
          .request()
          .url()
          .match(/example\.test\/(.+)\.manifest/)?.[1];
        const selected = versionId === olderVersionId ? older : latest;
        return route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({ release: selected }),
        });
      });
      await page.route(/https:\/\/example\.test\/(.+)\.seed\.json\.gz/, async (route) => {
        if (strategy === 'auto') await downloadReady;
        const versionId =
          route
            .request()
            .url()
            .match(/example\.test\/(.+)\.seed/)?.[1] ?? '';
        const body = assets.get(versionId);
        if (!body) return route.abort();
        return route.fulfill({ body, headers: { 'content-length': String(body.byteLength) } });
      });
      await page.route(
        'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases/latest',
        (route) =>
          route.fulfill({
            contentType: 'application/json',
            body: JSON.stringify({ tag_name: 'empty', published_at: null, assets: [] }),
          })
      );

      await page.addInitScript(
        ({ strategy, enabled, olderVersionId, initialFood }) => {
          if (!localStorage.getItem('calorie-tracker:app-preferences')) {
            localStorage.setItem(
              'calorie-tracker:app-preferences',
              JSON.stringify({
                datasetUpdateStrategy: strategy,
                inAppNotificationsEnabled: enabled,
                theme: 'dark',
              })
            );
            localStorage.setItem('calorie-tracker:food-seed-installed-version', olderVersionId);
            localStorage.setItem('calorie-tracker:foods', JSON.stringify([initialFood]));
            const now = new Date();
            const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
            localStorage.setItem(
              'calorie-tracker:diary-entries',
              JSON.stringify([
                {
                  id: 'referenced-entry',
                  foodId: initialFood.id,
                  date,
                  mealType: 'breakfast',
                  quantityG: 100,
                  createdAt: now.toISOString(),
                },
              ])
            );
          }
        },
        {
          strategy,
          enabled,
          olderVersionId,
          initialFood: seedFood('referenced-seed', 'Referenced seed food'),
        }
      );
      await page.goto('/');
      const settingsTab = page.getByRole('tab', { name: /settings/i }).first();
      await expect(settingsTab).toBeVisible();
      const diaryHeader = page.getByTestId('diary-selected-day-header');
      await expect(diaryHeader).toBeVisible();
      const beforeNotification = await diaryHeader.boundingBox();
      await expect(page.getByTestId('meal-section-breakfast')).toContainText('100 kcal');
      releaseDownload();
      if (strategy === 'auto') {
        await expect
          .poll(() =>
            page.evaluate(() => localStorage.getItem('calorie-tracker:food-seed-installed-version'))
          )
          .toBe(latestVersionId);
        if (enabled) {
          const banner = page.getByTestId('in-app-dataset-banner');
          await expect(banner).toContainText('Dataset updated');
          expect(await diaryHeader.boundingBox()).toEqual(beforeNotification);
          const bounds = await banner.boundingBox();
          expect(bounds!.height).toBeLessThanOrEqual(60);
          await expect(page.getByTestId('in-app-notification-overlay')).toHaveCSS(
            'position',
            'absolute'
          );
          await settingsTab.click();
          await page.getByRole('button', { name: 'Open Display & food settings' }).click();
          await expect(banner).toBeVisible();
          await page.getByRole('button', { name: 'Dismiss dataset notification' }).click();
          await expect(banner).toHaveCount(0);
        } else await expect(page.getByTestId('in-app-dataset-banner')).toHaveCount(0);
        await expect(page.getByTestId('food-database-update-banner')).toHaveCount(0);
      }
      if (strategy !== 'auto' || !enabled) {
        await settingsTab.click();
        await page.getByRole('button', { name: 'Open Display & food settings' }).click();
      }
      await page.getByRole('button', { name: /open data sources/i }).click();

      const browseSeedVersions = page.getByRole('button', { name: 'Browse seed versions' });
      await expect(browseSeedVersions).toBeVisible();
      await expect(page.getByText('Backward-compatible schema')).toHaveCount(0);
      await browseSeedVersions.click();
      await expect(page.getByRole('button', { name: 'Hide seed versions' })).toBeVisible();
      await expect(page.getByText(latestVersionId, { exact: true })).toHaveCount(0);
      await expect(page.getByText(olderVersionId, { exact: true })).toHaveCount(0);
      await expect(page.getByText('Backward-compatible schema')).toHaveCount(0);
      await expect(page.getByText('Version 2.1.0', { exact: true }).first()).toBeVisible();
      await page.getByRole('button', { name: 'Show technical details' }).click();
      const latestButton = page.getByRole('button', { name: `Use food seed ${latestVersionId}` });
      const olderButton = page.getByRole('button', { name: `Use food seed ${olderVersionId}` });
      if (strategy !== 'auto') {
        await expect(latestButton).toContainText('Use this version');
        expect(
          await page.evaluate(() =>
            localStorage.getItem('calorie-tracker:food-seed-installed-version')
          )
        ).toBe(olderVersionId);
        await latestButton.click();
        await expect(page.getByTestId('in-app-dataset-banner')).toContainText('Dataset updated');
      }
      await expect(page.getByLabel(`Active food seed version ${latestVersionId}`)).toBeVisible();
      await expect(page.getByText('Unverified', { exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Use food seed unverified' })).toBeDisabled();
      await expect(latestButton).toContainText('Selected');
      // Clear completion notices before reaching the persistent update notice beneath them.
      const completion = page.getByTestId('in-app-dataset-banner');
      while (await completion.isVisible()) await completion.click();
      if (strategy === 'notify' && enabled) {
        await page.getByRole('button', { name: 'Show food database update options' }).click();
        await page
          .getByRole('button', { name: 'Remind me later about food database updates' })
          .click();
        await expect(page.getByTestId('food-database-update-banner')).toHaveCount(0);
      }
      await page.getByRole('button', { name: 'Back to settings' }).click();
      await page.getByRole('button', { name: 'Back to settings' }).click();
      await page.getByRole('tab', { name: /diary/i }).first().click();
      await expect(page.getByTestId('meal-section-breakfast')).toContainText('250 kcal');
      await page
        .getByRole('tab', { name: /settings/i })
        .first()
        .click();
      await page.getByRole('button', { name: 'Open Display & food settings' }).click();
      await page.getByRole('button', { name: /open data sources/i }).click();
      await page.getByRole('button', { name: 'Show technical details' }).click();
      await page.getByRole('button', { name: 'Browse seed versions' }).click();
      await olderButton.click();
      await expect(olderButton).toContainText('Selected');
      await expect(page.getByLabel(`Active food seed version ${olderVersionId}`)).toBeVisible();
      await expect(page.getByText('Verified update available')).toBeVisible();
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              JSON.parse(window.localStorage.getItem('calorie-tracker:app-preferences') ?? '{}')
                .foodSeedVersionId
          )
        )
        .toBe(olderVersionId);

      await page.reload();
      await page.getByRole('button', { name: 'Show technical details' }).click();
      await page.getByRole('button', { name: 'Browse seed versions' }).click();
      await expect(
        page.getByRole('button', { name: `Use food seed ${olderVersionId}` })
      ).toContainText('Selected');
    });
  }

  test('opens the Settings About data sources screen', async ({ page }) => {
    test.setTimeout(60_000);
    const foods = Array.from({ length: 6001 }, (_, index) => ({
      id: index === 0 ? 'e2e-branded-food' : `e2e-branded-food-${index}`,
      name: index === 0 ? 'E2E Branded Cereal' : `E2E Branded Food ${index}`,
      caloriesPer100g: 380,
      proteinPer100g: 8,
      carbsPer100g: 74,
      fatPer100g: 4,
      servingSizeG: 40,
      servingUnit: null,
      servingWeightsG: {},
      barcode: `000000${String(index).padStart(6, '0')}`,
      source: 'openfoodfacts',
      createdAt: '2026-06-10T00:00:00.000Z',
    }));
    await page.addInitScript(
      (initialFood) => {
        if (localStorage.getItem('calorie-tracker:diary-entries')) return;
        localStorage.setItem('calorie-tracker:foods', JSON.stringify([initialFood]));
        const now = new Date();
        const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        localStorage.setItem(
          'calorie-tracker:diary-entries',
          JSON.stringify([
            {
              id: 'branded-entry',
              foodId: initialFood.id,
              date,
              mealType: 'breakfast',
              quantityG: 100,
              createdAt: now.toISOString(),
            },
          ])
        );
      },
      { ...foods[0], caloriesPer100g: 100 }
    );
    const databasePayload = JSON.stringify({
      foods,
    });
    const firstDownloadChunk = databasePayload.slice(0, Math.floor(databasePayload.length / 2));
    const secondDownloadChunk = databasePayload.slice(firstDownloadChunk.length);
    await page.addInitScript(() => {
      window.requestAnimationFrame = (callback) =>
        window.setTimeout(() => callback(performance.now()), 50);
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({
          units: 'imperial',
          measurementSystem: 'metric',
          theme: 'system',
          countryCode: 'US',
          mealTypeTimeBuckets: [{ startTime: '00:00', endTime: '23:59', mealType: 'breakfast' }],
        })
      );
    });
    await page.addInitScript(
      ({ bodyChunks, downloadUrl }) => {
        const originalFetch = window.fetch.bind(window);

        window.fetch = async (input, init) => {
          const requestUrl =
            typeof input === 'string'
              ? input
              : input instanceof Request
                ? input.url
                : String(input);

          if (requestUrl !== downloadUrl) {
            return originalFetch(input, init);
          }

          const encoder = new TextEncoder();
          return new Response(
            new ReadableStream({
              start(controller) {
                controller.enqueue(encoder.encode(bodyChunks[0]));
                setTimeout(() => {
                  controller.enqueue(encoder.encode(bodyChunks[1]));
                  controller.close();
                }, 3000);
              },
            }),
            {
              status: 200,
              headers: {
                'content-length': String(bodyChunks.join('').length),
                'content-type': 'application/json',
              },
            }
          );
        };
      },
      {
        bodyChunks: [firstDownloadChunk, secondDownloadChunk],
        downloadUrl: 'https://example.test/e2e-us-branded-foods.json',
      }
    );
    await page.route('https://example.test/unused.manifest.json', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          schemaVersion: 1,
          totals: {
            brandedSeedCount: foods.length * 2,
            brandedSeedCountsByCountry: { us: foods.length, au: foods.length },
          },
        }),
      })
    );
    let australiaDownloadAttempts = 0;
    await page.route('https://example.test/e2e-au-branded-foods.json', (route) => {
      australiaDownloadAttempts += 1;
      return route.abort('failed');
    });
    const brandedVersion = {
      versionId: '2.0.0+20260610T000000Z',
      semver: '2.0.0',
      compatibility: 'compatible',
      runAt: '2026-06-10T00:00:00.000Z',
      verified: true,
      releaseTag: 'food-seed-v2.0.0-20260610T000000Z',
      compression: { codec: 'none', mediaType: 'application/json', fileExtension: '.json' },
      assets: {
        generic: 'https://example.test/unused.seed.json',
        brandedTemplate: 'https://example.test/foods-{country}.branded.json',
        manifest: 'https://example.test/unused.manifest.json',
        sha256: 'a'.repeat(64),
      },
    };
    const olderBrandedVersion = {
      ...brandedVersion,
      versionId: '2.0.0+20260601T000000Z',
      runAt: '2026-06-01T00:00:00.000Z',
      releaseTag: 'food-seed-v2.0.0-20260601T000000Z',
    };
    const additionalBrandedVersions = Array.from({ length: 5 }, (_, index) => {
      const day = 9 - index;
      const paddedDay = String(day).padStart(2, '0');
      return {
        ...brandedVersion,
        versionId: `2.0.0+202606${paddedDay}T000000Z`,
        runAt: `2026-06-${paddedDay}T00:00:00.000Z`,
        releaseTag: `food-seed-v2.0.0-202606${paddedDay}T000000Z`,
      };
    });
    const allBrandedVersions = [brandedVersion, ...additionalBrandedVersions, olderBrandedVersion];
    await page.route(
      'https://github.com/everlastingcrown/calorie-tracker-data/releases/download/food-seed-index/foods.versions.json',
      (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            schemaVersion: 1,
            updatedAt: brandedVersion.runAt,
            latestVerified: brandedVersion.versionId,
            versions: allBrandedVersions,
          }),
        })
    );
    await page.route(
      'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases?per_page=100',
      (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify(
            allBrandedVersions.map((version) => ({
              tag_name: version.releaseTag,
              published_at: version.runAt,
              assets: [
                {
                  name: 'foods-us.branded.json',
                  size: Buffer.byteLength(databasePayload),
                  digest: `sha256:${createHash('sha256').update(databasePayload).digest('hex')}`,
                  browser_download_url: 'https://example.test/e2e-us-branded-foods.json',
                },
                {
                  name: 'foods-au.branded.json',
                  size: Buffer.byteLength(databasePayload),
                  digest: `sha256:${createHash('sha256').update(databasePayload).digest('hex')}`,
                  browser_download_url: 'https://example.test/e2e-au-branded-foods.json',
                },
              ],
            }))
          ),
        })
    );

    await page.goto('/');
    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();

    await page.getByRole('button', { name: /use dark theme/i }).click();
    await page.getByRole('button', { name: /open data sources/i }).click();

    await expect(page.getByTestId('data-sources-screen')).toBeVisible();
    await expect(page.getByText(brandedVersion.versionId, { exact: true })).toHaveCount(0);
    await expect(
      page.getByText(`Version ${brandedVersion.versionId}`, { exact: true })
    ).toHaveCount(0);
    await expect(page.getByText('Version 2.0.0', { exact: true }).first()).toBeVisible();
    const technicalDetails = page.getByRole('button', { name: 'Show technical details' });
    await expect(technicalDetails).toHaveCSS('background-color', 'rgb(31, 41, 55)');
    await technicalDetails.click();
    await expect(
      page.getByText(`Version ${brandedVersion.versionId}`, { exact: true }).first()
    ).toBeVisible();
    await page.getByRole('button', { name: 'Hide technical details' }).click();
    await expect(
      page.getByText(`Version ${brandedVersion.versionId}`, { exact: true })
    ).toHaveCount(0);
    await page.getByRole('button', { name: 'Show technical details' }).click();
    const darkSeedDisclosure = page.getByRole('button', { name: 'Browse seed versions' });
    await expect(darkSeedDisclosure).toBeVisible();
    await expect(darkSeedDisclosure).toHaveCSS('border-color', 'rgb(55, 65, 81)');
    await expect(page.getByText('Database licenses')).toBeVisible();
    await expect(page.getByText('USDA FoodData Central')).toBeVisible();
    await expect(
      page.getByText('CC0 1.0 Universal (public domain)', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('Australian Food Composition Database', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('Creative Commons Attribution 4.0 Australia (CC BY 4.0)', { exact: true })
    ).toBeVisible();
    await expect(page.getByText('Open Food Facts', { exact: true })).toBeVisible();
    await expect(
      page.getByText('Open Database License (ODbL) 1.0; Database Contents License (DbCL) 1.0', {
        exact: true,
      })
    ).toBeVisible();
    await expect(page.getByText('0 foods bundled; fetched on demand')).toBeVisible();
    await expect(page.getByRole('link', { name: /open open food facts license/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /open open food facts source/i })).toBeVisible();
    await expect(
      page.getByTestId('data-sources-screen').getByText('Branded food databases')
    ).toBeVisible();
    await expect(page.getByText('Suggested for US')).toBeVisible();
    await expect(page.getByText('Suggested', { exact: true }).first()).toBeVisible();
    const dataSourcesScreen = page.getByTestId('data-sources-screen');
    await expect(
      dataSourcesScreen.getByText('United States', { exact: true }).first()
    ).toBeVisible();
    await expect(dataSourcesScreen.getByText(/6,001 foods/).first()).toBeVisible();
    await expect(dataSourcesScreen.getByText('Australia', { exact: true }).first()).toBeHidden();

    await page.getByLabel(/show all branded databases/i).click();
    await expect(dataSourcesScreen.getByText('Australia', { exact: true }).first()).toBeVisible();

    await page
      .getByRole('button', {
        name: `Download Australia branded food database version ${brandedVersion.versionId}`,
      })
      .click();
    const australiaInstallError = page.getByTestId(
      `install-error-off-au-${brandedVersion.versionId}`
    );
    await expect(australiaInstallError).toContainText(
      `Australia version ${brandedVersion.versionId} failed to install`
    );
    const retryAustraliaInstall = page.getByRole('button', {
      name: `Retry Australia branded food database version ${brandedVersion.versionId} install`,
    });
    await retryAustraliaInstall.click();
    await expect.poll(() => australiaDownloadAttempts).toBe(2);
    await page.getByLabel(/show all branded databases/i).click();
    await expect(dataSourcesScreen.getByText('Australia', { exact: true }).first()).toBeVisible();
    await expect(retryAustraliaInstall).toBeVisible();

    await page
      .getByRole('button', {
        name: `Download United States branded food database version ${brandedVersion.versionId}`,
      })
      .click();

    await expect(page.getByTestId('install-progress-off-us')).toBeVisible();
    await expect(page.getByText('Downloading', { exact: true })).toBeVisible();

    const stayDialog = new Promise<void>((resolve) => {
      page.once('dialog', async (dialog) => {
        expect(dialog.message()).toContain('Are you sure?');
        expect(dialog.message()).toContain('cancel the branded food database install');
        await dialog.dismiss();
        resolve();
      });
    });
    await page.getByRole('button', { name: /back to settings/i }).click();
    await stayDialog;
    await expect(page.getByTestId('data-sources-screen')).toBeVisible();
    await expect(page.getByTestId('install-progress-off-us')).toBeVisible();

    const leaveDialog = new Promise<void>((resolve) => {
      page.once('dialog', async (dialog) => {
        expect(dialog.message()).toContain('Are you sure?');
        await dialog.accept();
        resolve();
      });
    });
    await page.getByRole('button', { name: /back to settings/i }).click();
    await leaveDialog;
    await expect(page.getByTestId('data-sources-screen')).toHaveCount(0);
    await page.getByRole('button', { name: /open data sources/i }).click();
    await expect(page.getByTestId('install-progress-off-us')).toHaveCount(0);
    await page.getByRole('button', { name: 'Show technical details' }).click();
    // Install errors belong to the screen session; recreate the failed Australia
    // install after returning so the remaining disclosure/retry checks retain it.
    await page.getByLabel(/show all branded databases/i).click();
    await page
      .getByRole('button', {
        name: `Download Australia branded food database version ${brandedVersion.versionId}`,
      })
      .click();
    await expect(australiaInstallError).toBeVisible();
    await page.getByLabel(/show all branded databases/i).click();
    await page
      .getByRole('button', {
        name: `Download United States branded food database version ${brandedVersion.versionId}`,
      })
      .click();

    await expect(
      page.getByLabel(
        `Active United States branded food database version ${brandedVersion.versionId}`
      )
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('branded-database-tile-off-us')).toHaveCount(1);

    await expect(
      dataSourcesScreen.getByText('United States', { exact: true }).first()
    ).toBeVisible();
    await expect(dataSourcesScreen.getByText('Australia', { exact: true }).first()).toBeVisible();
    await page
      .getByRole('button', { name: /browse united states branded food database versions/i })
      .click();
    const versionFilter = page.getByRole('textbox', {
      name: /filter united states branded food database versions/i,
    });
    const alternateVersionButtons = page.getByRole('button', {
      name: /use united states branded food database version/i,
    });
    await expect(versionFilter).toBeVisible();
    await expect(page.getByTestId('data-sources-screen')).toHaveCSS(
      'background-color',
      'rgb(17, 24, 39)'
    );
    await expect(versionFilter).toHaveCSS('background-color', 'rgb(31, 41, 55)');
    await expect(alternateVersionButtons).toHaveCount(5);
    await expect(
      page.getByLabel(
        '5 of 6 United States branded food database versions shown, sorted newest first'
      )
    ).toBeVisible();
    await expect(
      page.getByRole('button', {
        name: `Use United States branded food database version ${olderBrandedVersion.versionId}`,
      })
    ).toHaveCount(0);

    await page
      .getByRole('button', {
        name: /sort united states branded food database versions oldest first/i,
      })
      .click();
    await expect(
      page.getByLabel(
        '5 of 6 United States branded food database versions shown, sorted oldest first'
      )
    ).toBeVisible();
    await expect(
      page.getByRole('button', {
        name: `Use United States branded food database version ${olderBrandedVersion.versionId}`,
      })
    ).toHaveCount(0);
    await page
      .getByRole('button', {
        name: /show all united states branded food database versions/i,
      })
      .click();
    await expect(alternateVersionButtons).toHaveCount(6);
    await expect(
      page.getByRole('button', {
        name: `Use United States branded food database version ${olderBrandedVersion.versionId}`,
      })
    ).toBeVisible();

    await versionFilter.fill(olderBrandedVersion.versionId);
    await expect(alternateVersionButtons).toHaveCount(1);
    await expect(
      page.getByLabel(
        '1 of 1 United States branded food database versions shown, sorted oldest first'
      )
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: /remove united states branded food database/i })
    ).toBeVisible();

    const downgradeDialog = new Promise<void>((resolve) => {
      page.once('dialog', async (dialog) => {
        expect(dialog.message()).toContain('older than installed version');
        await dialog.accept();
        resolve();
      });
    });
    await page
      .getByRole('button', {
        name: `Use United States branded food database version ${olderBrandedVersion.versionId}`,
      })
      .click();
    await downgradeDialog;
    await expect(
      page.getByLabel(
        `Active United States branded food database version ${olderBrandedVersion.versionId}`
      )
    ).toBeVisible();

    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.getByRole('button', { name: 'Back to settings' }).click();
    await page.getByRole('tab', { name: /diary/i }).first().click();
    await expect(page.getByTestId('meal-section-breakfast')).toContainText('380 kcal');
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('E2E Branded Cereal');

    await expect(page.getByRole('button', { name: /select e2e branded cereal/i })).toBeVisible();
    await page.getByRole('button', { name: /select e2e branded cereal/i }).click();
    await page.getByRole('button', { name: /add selected food to diary/i }).click();
    await expect(
      page.getByTestId('meal-section-breakfast').getByText('E2E Branded Cereal').first()
    ).toBeVisible();

    await page
      .getByRole('tab', { name: /settings/i })
      .first()
      .click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    await page.getByRole('button', { name: /open data sources/i }).click();
    await page.getByRole('button', { name: 'Show technical details' }).click();
    const removalDialog = new Promise<void>((resolve) => {
      page.once('dialog', async (dialog) => {
        expect(dialog.message()).toContain('diary entries or saved meals');
        expect(dialog.message()).toContain('continue to work');
        await dialog.accept();
        resolve();
      });
    });
    await page.getByRole('button', { name: /remove united states branded food database/i }).click();
    await removalDialog;

    await expect(page.getByText('United States branded food database removed.')).toBeVisible();
    await expect(
      page.getByLabel(
        `Active United States branded food database version ${olderBrandedVersion.versionId}`
      )
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: /download united states branded food database/i }).first()
    ).toBeVisible();

    await page.getByRole('button', { name: /back to settings/i }).click();
    await page.goto('/');
    await page.getByRole('button', { name: /add food to diary/i }).click();
    await page.getByRole('textbox', { name: /search food databases/i }).fill('E2E Branded Cereal');

    await expect(page.getByRole('button', { name: /select e2e branded cereal/i })).toBeVisible();
    await page.getByRole('button', { name: /close food library/i }).click();
    await expect(
      page.getByTestId('meal-section-breakfast').getByText('E2E Branded Cereal').first()
    ).toBeVisible();
  });
});
