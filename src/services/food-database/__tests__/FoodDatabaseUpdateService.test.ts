import {
  FOOD_DATABASE_UPDATE_CHECK_INTERVAL_MS,
  FoodDatabaseUpdateService,
  type FoodDatabaseUpdateStorage,
} from '../FoodDatabaseUpdateService';
import type { InstalledFoodDatabase } from '@/types';
import type { BrandedFoodDatabaseManifestItem } from '../BrandedFoodDatabaseService';

const installed: InstalledFoodDatabase = {
  id: 'off-us',
  countryCode: 'US',
  countryName: 'United States',
  version: '2026-06',
  foodCount: 10,
  source: 'Open Food Facts',
  license: 'ODbL',
  sha256: 'a'.repeat(64),
  sizeBytes: 100,
  installedAt: '2026-06-01T00:00:00.000Z',
  updatedAt: '2026-06-01T00:00:00.000Z',
};

function available(version = '2026-08'): BrandedFoodDatabaseManifestItem {
  return {
    id: 'off-us',
    countryCode: 'US',
    countryName: 'United States',
    version,
    foodCount: 12,
    url: 'https://example.test/us.json',
    sha256: 'b'.repeat(64),
    source: 'Open Food Facts',
    updatedAt: `${version}-01T00:00:00.000Z`,
  };
}

function memoryStorage(
  initial: string | null = null
): FoodDatabaseUpdateStorage & { value: string | null } {
  return {
    value: initial,
    async read() {
      return this.value;
    },
    async write(value) {
      this.value = value;
    },
  };
}

describe('FoodDatabaseUpdateService', () => {
  it('reports the newest version for each installed database', async () => {
    const source = {
      getInstalledDatabases: jest.fn(() => [installed]),
      fetchManifest: jest.fn(async () => ({ databases: [available('2026-07'), available()] })),
    };
    const service = new FoodDatabaseUpdateService(source, memoryStorage(), () => 1_000);

    await expect(service.check()).resolves.toEqual({
      skipped: false,
      updates: [
        {
          databaseId: 'off-us',
          countryName: 'United States',
          installedVersion: '2026-06',
          availableVersion: '2026-08',
        },
      ],
    });
    expect(source.fetchManifest).toHaveBeenCalledWith({ forceRefresh: true });
  });

  it('does not notify when the installed version is current', async () => {
    const source = {
      getInstalledDatabases: jest.fn(() => [installed]),
      fetchManifest: jest.fn(async () => ({ databases: [available('2026-06')] })),
    };

    await expect(new FoodDatabaseUpdateService(source, memoryStorage()).check()).resolves.toEqual({
      skipped: false,
      updates: [],
    });
  });

  it('debounces checks for 24 hours', async () => {
    const storage = memoryStorage(
      JSON.stringify({
        lastCheckedAt: 5_000,
        snoozedUntil: null,
        dismissedUpdates: [],
      })
    );
    const source = {
      getInstalledDatabases: jest.fn(() => [installed]),
      fetchManifest: jest.fn(async () => ({ databases: [available()] })),
    };
    const service = new FoodDatabaseUpdateService(
      source,
      storage,
      () => 5_000 + FOOD_DATABASE_UPDATE_CHECK_INTERVAL_MS - 1
    );

    await expect(service.check()).resolves.toEqual({ skipped: true, updates: [] });
    expect(source.fetchManifest).not.toHaveBeenCalled();
  });

  it('respects remind me later until the snooze expires', async () => {
    const storage = memoryStorage();
    let now = 10_000;
    const source = {
      getInstalledDatabases: jest.fn(() => [installed]),
      fetchManifest: jest.fn(async () => ({ databases: [available()] })),
    };
    const service = new FoodDatabaseUpdateService(source, storage, () => now);
    const first = await service.check();
    expect(first.updates).toHaveLength(1);
    await service.remindLater();

    now += FOOD_DATABASE_UPDATE_CHECK_INTERVAL_MS - 1;
    await expect(service.check()).resolves.toEqual({ skipped: true, updates: [] });
    expect(source.fetchManifest).toHaveBeenCalledTimes(1);
  });

  it('keeps dismissed versions hidden but allows a later version to notify', async () => {
    const storage = memoryStorage();
    let now = 1_000;
    let manifest = [available()];
    const source = {
      getInstalledDatabases: jest.fn(() => [installed]),
      fetchManifest: jest.fn(async () => ({ databases: manifest })),
    };
    const service = new FoodDatabaseUpdateService(source, storage, () => now);
    const first = await service.check();
    await service.dismiss(first.updates);
    now += FOOD_DATABASE_UPDATE_CHECK_INTERVAL_MS;
    await expect(service.check()).resolves.toEqual({ skipped: false, updates: [] });

    manifest = [available('2026-09')];
    now += FOOD_DATABASE_UPDATE_CHECK_INTERVAL_MS;
    await expect(service.check()).resolves.toMatchObject({
      updates: [{ availableVersion: '2026-09' }],
    });
  });
});
