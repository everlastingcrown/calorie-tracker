import { expect, test } from '@playwright/test';

for (const enabled of [true, false]) {
  test(`dataset update checks continue with notifications enabled=${enabled}`, async ({ page }) => {
    const versionId = '2.1.0+20260801T000000Z';
    const releaseTag = 'food-seed-v2.1.0-20260801T000000Z';
    await page.addInitScript((notificationsEnabled) => {
      window.localStorage.setItem(
        'calorie-tracker:app-preferences',
        JSON.stringify({ inAppNotificationsEnabled: notificationsEnabled })
      );
      window.localStorage.setItem(
        'calorie-tracker:installed-food-databases',
        JSON.stringify([
          {
            id: 'off-us',
            countryCode: 'US',
            countryName: 'United States',
            version: '2.0.0+20260601T000000Z',
            foodCount: 10,
            source: 'Open Food Facts',
            license: 'ODbL 1.0',
            sha256: 'a'.repeat(64),
            sizeBytes: 100,
            installedAt: '2026-06-01T00:00:00.000Z',
            updatedAt: '2026-06-01T00:00:00.000Z',
          },
        ])
      );
      window.localStorage.removeItem('calorie-tracker:food-database-update-status');
    }, enabled);
    await page.route(
      'https://github.com/everlastingcrown/calorie-tracker-data/releases/download/food-seed-index/foods.versions.json',
      (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify({
            schemaVersion: 1,
            updatedAt: '2026-08-01T00:00:00.000Z',
            latestVerified: versionId,
            versions: [
              {
                versionId,
                semver: '2.1.0',
                compatibility: 'compatible',
                runAt: '2026-08-01T00:00:00.000Z',
                verified: true,
                releaseTag,
                compression: {
                  codec: 'gzip',
                  mediaType: 'application/gzip',
                  fileExtension: '.gz',
                },
                assets: {
                  generic: 'https://example.test/foods.seed.json.gz',
                  brandedTemplate: 'https://example.test/foods-{country}.branded.json.gz',
                  manifest: 'https://example.test/update.manifest.json',
                  sha256: 'c'.repeat(64),
                },
              },
            ],
          }),
        })
    );
    await page.route(
      'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases?per_page=100',
      (route) =>
        route.fulfill({
          contentType: 'application/json',
          body: JSON.stringify([
            {
              tag_name: releaseTag,
              published_at: '2026-08-01T00:00:00.000Z',
              assets: [
                {
                  name: 'foods-us.branded.json',
                  size: 100,
                  digest: `sha256:${'b'.repeat(64)}`,
                  browser_download_url: 'https://example.test/foods-us.branded.json',
                },
              ],
            },
          ]),
        })
    );

    let releaseManifest!: () => void;
    const manifestReady = new Promise<void>((resolve) => {
      releaseManifest = resolve;
    });
    await page.route('https://example.test/update.manifest.json', async (route) => {
      await manifestReady;
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          schemaVersion: 1,
          totals: { brandedSeedCountsByCountry: { us: 10 } },
        }),
      });
    });

    await page.goto('/settings/display');
    const content = page.getByRole('switch', { name: 'In-app notifications', exact: true });
    await expect(content).toBeVisible();
    if (enabled) {
      await page.getByRole('button', { name: /use dark theme/i }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    }
    const before = await content.boundingBox();
    releaseManifest();
    const banner = page.getByTestId('food-database-update-banner');
    if (!enabled) {
      await expect
        .poll(() =>
          page.evaluate(
            () =>
              JSON.parse(
                window.localStorage.getItem('calorie-tracker:food-database-update-status') ?? '{}'
              ).lastCheckedAt
          )
        )
        .toBeTruthy();
      await expect(banner).toHaveCount(0);
      return;
    }
    await expect(banner).toBeVisible();
    expect(await content.boundingBox()).toEqual(before);
    expect((await banner.boundingBox())!.height).toBeLessThanOrEqual(72);
    await page.getByRole('button', { name: 'Show food database update options' }).click();
    expect(await content.boundingBox()).toEqual(before);
    await expect(banner).toContainText('United States: 2.0.0+20260601T000000Z');
    await expect(banner).toContainText(versionId);

    await page.getByRole('button', { name: 'Hide food database update options' }).click();
    expect(await content.boundingBox()).toEqual(before);
    // Controls outside the overlay remain reachable.
    await page.getByRole('button', { name: /use light theme/i }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.getByRole('button', { name: 'View food database updates' }).click();
    await expect(page).toHaveURL(/\/settings\/data-sources\?updates=off-us/);
    await expect(page.getByTestId('data-sources-screen')).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Hide United States branded food database versions' })
    ).toBeVisible({ timeout: 15_000 });
    // Navigate within the app to keep session deduplication alive.
    await page.getByRole('button', { name: 'Back to settings', exact: true }).click();
    await page.getByRole('button', { name: 'Open Display & food settings' }).click();
    const toggle = page.getByRole('switch', { name: 'In-app notifications', exact: true });
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await expect(banner).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toBeChecked();
    await expect(banner).toHaveCount(0);
  });
}

test('dataset strategy defaults to notify and persists all choices in dark theme', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .getByRole('tab', { name: /settings/i })
    .first()
    .click();
  await page.getByRole('button', { name: /open display.*settings/i }).click();
  await page.getByRole('button', { name: /dark theme/i }).click();
  await page.goto('/settings/data-sources');
  await expect(page.getByRole('radio', { name: 'Notify when available' })).toBeChecked();
  for (const label of ['Auto update', 'Manual update', 'Notify when available']) {
    await page.getByRole('radio', { name: label, exact: true }).click();
    await page.reload();
    await expect(page.getByRole('radio', { name: label, exact: true })).toBeChecked();
  }
});

test('manual strategy makes no startup dataset requests', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem(
      'calorie-tracker:app-preferences',
      JSON.stringify({ datasetUpdateStrategy: 'manual' })
    );
  });
  const requests: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('calorie-tracker-data')) requests.push(request.url());
  });
  await page.goto('/');
  await expect(page.getByRole('tab', { name: /settings/i }).first()).toBeVisible();
  expect(requests).toEqual([]);
  await expect(page.getByTestId('food-database-update-banner')).toHaveCount(0);
});

test('strategy changes immediately check despite a recent foreground check', async ({ page }) => {
  const previousCheck = Date.now() - 1000;
  await page.addInitScript((lastCheckedAt) => {
    localStorage.setItem(
      'calorie-tracker:app-preferences',
      JSON.stringify({ datasetUpdateStrategy: 'notify', theme: 'dark' })
    );
    localStorage.setItem(
      'calorie-tracker:food-database-update-status',
      JSON.stringify({ lastCheckedAt })
    );
  }, previousCheck);
  await page.route('**/foods.versions.json', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        schemaVersion: 1,
        updatedAt: '2026-08-01T00:00:00.000Z',
        latestVerified: null,
        versions: [],
      }),
    })
  );
  const checkedAt = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('calorie-tracker:food-database-update-status') ?? '{}')
          .lastCheckedAt
    );
  await page.goto('/settings/data-sources');
  await expect(page.getByRole('radio', { name: 'Notify when available' })).toBeChecked();
  expect(await checkedAt()).toBe(previousCheck);
  await page.getByRole('radio', { name: 'Auto update', exact: true }).click();
  await expect.poll(checkedAt).toBeGreaterThan(previousCheck);
  const autoCheck = await checkedAt();
  await page.getByRole('radio', { name: 'Manual update', exact: true }).click();
  await expect(page.getByRole('radio', { name: 'Manual update', exact: true })).toBeChecked();
  expect(await checkedAt()).toBe(autoCheck);
  await page.getByRole('radio', { name: 'Auto update', exact: true }).click();
  await expect.poll(checkedAt).toBeGreaterThan(autoCheck);
  const secondAutoCheck = await checkedAt();
  await page.getByRole('radio', { name: 'Notify when available', exact: true }).click();
  await expect.poll(checkedAt).toBeGreaterThan(secondAutoCheck);
});
