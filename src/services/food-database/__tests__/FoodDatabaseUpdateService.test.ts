const mockRefreshStores = jest.fn();
jest.mock('@/stores/refreshAfterDatasetCommit', () => ({
  refreshStoresAfterDatasetCommit: () => mockRefreshStores(),
}));
beforeEach(() => mockRefreshStores.mockClear());
jest.mock('@/stores/preferencesStore', () => ({
  usePreferencesStore: { getState: () => ({ setFoodSeedVersionPreference: jest.fn() }) },
}));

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

  it('reports bundled seed updates through the same update path', async () => {
    const source = {
      getInstalledDatabases: jest.fn(() => []),
      fetchManifest: jest.fn(),
    };
    const installedSeed = {
      versionId: '2.0.0+old',
      semver: '2.0.0',
      compatibility: 'compatible' as const,
      runAt: '2026-06-01T00:00:00.000Z',
      verified: true,
      releaseTag: 'old',
      compression: { codec: 'gzip', mediaType: 'application/gzip', fileExtension: '.gz' },
      assets: {
        generic: 'https://example.test/old.gz',
        brandedTemplate: 'https://example.test/{country}.gz',
        manifest: 'https://example.test/old.json',
        sha256: 'a'.repeat(64),
      },
    };
    const latestSeed = {
      ...installedSeed,
      versionId: '2.1.0+new',
      semver: '2.1.0',
      runAt: '2026-08-01T00:00:00.000Z',
      releaseTag: 'new',
    };
    const seedSource = {
      installedVersionId: jest.fn(() => installedSeed.versionId),
      installVersion: jest.fn(async () => true),
      fetchIndex: jest.fn(async () => ({
        schemaVersion: 1 as const,
        updatedAt: latestSeed.runAt,
        latestVerified: latestSeed.versionId,
        versions: [installedSeed, latestSeed],
      })),
    };

    await expect(
      new FoodDatabaseUpdateService(source, memoryStorage(), () => 1_000, seedSource).check()
    ).resolves.toEqual({
      skipped: false,
      updates: [
        {
          databaseId: 'bundled-food-seed',
          countryName: 'Bundled food seed',
          installedVersion: '2.0.0',
          availableVersion: '2.1.0',
        },
      ],
    });
    expect(source.fetchManifest).not.toHaveBeenCalled();
    expect(seedSource.fetchIndex).toHaveBeenCalledWith({ forceRefresh: true });
    expect(seedSource.installVersion).not.toHaveBeenCalled();
    const applied = jest.fn();
    await new FoodDatabaseUpdateService(
      source,
      memoryStorage(),
      () => 1000,
      seedSource,
      applied
    ).check('auto');
    expect(seedSource.installVersion).toHaveBeenCalledWith(latestSeed);
    expect(mockRefreshStores).toHaveBeenCalledTimes(1);
    expect(applied).toHaveBeenCalledWith(
      expect.objectContaining({ databaseId: 'bundled-food-seed' })
    );
    applied.mockClear();
    mockRefreshStores.mockClear();
    seedSource.installVersion.mockResolvedValue(false);
    await new FoodDatabaseUpdateService(
      source,
      memoryStorage(),
      () => 1000,
      seedSource,
      applied
    ).check('auto');
    expect(applied).not.toHaveBeenCalled();
    expect(mockRefreshStores).not.toHaveBeenCalled();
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

describe('dataset update strategies', () => {
  it('does not read status or fetch either manifest in manual mode', async () => {
    const source = { getInstalledDatabases: jest.fn(), fetchManifest: jest.fn() };
    const storage = { read: jest.fn(), write: jest.fn() };
    const seed = { installedVersionId: jest.fn(), fetchIndex: jest.fn() };
    const service = new FoodDatabaseUpdateService(source, storage, Date.now, seed);
    await expect(service.check('manual', { bypassDebounce: true })).resolves.toEqual({
      updates: [],
      skipped: true,
    });
    expect(storage.read).not.toHaveBeenCalled();
    expect(source.fetchManifest).not.toHaveBeenCalled();
    expect(seed.fetchIndex).not.toHaveBeenCalled();
  });

  it('auto installs only installed countries, ignoring notification snoozes and dismissals', async () => {
    const item = available();
    const source = {
      getInstalledDatabases: () => [installed],
      fetchManifest: jest.fn(async () => ({ databases: [item, { ...item, id: 'off-gb' }] })),
      install: jest.fn(async () => installed),
    };
    const storage = memoryStorage(
      JSON.stringify({ snoozedUntil: 999999, dismissedUpdates: ['off-us:2026-08'] })
    );
    const applied = jest.fn();
    const service = new FoodDatabaseUpdateService(source, storage, () => 1000, null, applied);
    await expect(service.check('auto')).resolves.toEqual({ updates: [], skipped: false });
    expect(source.install).toHaveBeenCalledTimes(1);
    expect(source.install).toHaveBeenCalledWith(item);
    expect(mockRefreshStores).toHaveBeenCalledTimes(1);
    expect(applied).toHaveBeenCalledWith(expect.objectContaining({ databaseId: 'off-us' }));
  });

  it('notify detects but does not install, then a later auto cycle applies without restarting', async () => {
    let now = 1000;
    const source = {
      getInstalledDatabases: () => [installed],
      fetchManifest: jest.fn(async () => ({ databases: [available()] })),
      install: jest.fn(async () => installed),
    };
    const service = new FoodDatabaseUpdateService(source, memoryStorage(), () => now);
    expect((await service.check('notify')).updates).toHaveLength(1);
    expect(source.install).not.toHaveBeenCalled();
    now += FOOD_DATABASE_UPDATE_CHECK_INTERVAL_MS;
    await service.check('auto');
    expect(source.install).toHaveBeenCalledTimes(1);
  });

  it.each(['notify', 'manual'] as const)(
    'switching from %s to auto bypasses a recent check and applies updates',
    async (previousStrategy) => {
      const storage = memoryStorage(JSON.stringify({ lastCheckedAt: 500 }));
      const source = {
        getInstalledDatabases: () => [installed],
        fetchManifest: jest.fn(async () => ({ databases: [available()] })),
        install: jest.fn(async () => installed),
      };
      const service = new FoodDatabaseUpdateService(source, storage, () => 1000);
      await service.check(previousStrategy);
      expect(source.fetchManifest).not.toHaveBeenCalled();
      await expect(service.check('auto', { bypassDebounce: true })).resolves.toEqual({
        skipped: false,
        updates: [],
      });
      expect(source.fetchManifest).toHaveBeenCalledWith({ forceRefresh: true });
      expect(source.install).toHaveBeenCalledWith(available());
      expect(JSON.parse(storage.value!).lastCheckedAt).toBe(1000);
      await expect(service.check('auto')).resolves.toEqual({ skipped: true, updates: [] });
      expect(source.install).toHaveBeenCalledTimes(1);
    }
  );

  it.each([true, false])(
    'notify still honors snooze/dismiss after a strategy change (snoozed=%s)',
    async (snoozed) => {
      const storage = memoryStorage(
        JSON.stringify({
          lastCheckedAt: 500,
          snoozedUntil: snoozed ? 2000 : null,
          dismissedUpdates: ['off-us:2026-08'],
        })
      );
      const source = {
        getInstalledDatabases: () => [installed],
        fetchManifest: jest.fn(async () => ({ databases: [available()] })),
        install: jest.fn(),
      };
      const service = new FoodDatabaseUpdateService(source, storage, () => 1000);
      await expect(service.check('notify', { bypassDebounce: true })).resolves.toEqual({
        skipped: snoozed,
        updates: [],
      });
      expect(source.fetchManifest).toHaveBeenCalledTimes(snoozed ? 0 : 1);
      expect(source.install).not.toHaveBeenCalled();
    }
  );

  it.each([false, true])(
    'runs a strategy change after an in-flight check (failed=%s)',
    async (failed) => {
      let complete!: (value: { databases: BrandedFoodDatabaseManifestItem[] }) => void;
      let fail!: (error: Error) => void;
      const pending = new Promise<{ databases: BrandedFoodDatabaseManifestItem[] }>(
        (resolve, reject) => {
          complete = resolve;
          fail = reject;
        }
      );
      const source = {
        getInstalledDatabases: () => [installed],
        fetchManifest: jest
          .fn()
          .mockReturnValueOnce(pending)
          .mockResolvedValue({ databases: [available()] }),
        install: jest.fn(async () => installed),
      };
      const service = new FoodDatabaseUpdateService(source, memoryStorage(), () => 1000);
      const notify = service.check('notify').catch(() => undefined);
      const auto = service.check('auto', { bypassDebounce: true });
      expect(source.install).not.toHaveBeenCalled();
      if (failed) fail(new Error('offline'));
      else complete({ databases: [available()] });
      await notify;
      await expect(auto).resolves.toEqual({ skipped: false, updates: [] });
      expect(source.fetchManifest).toHaveBeenCalledTimes(2);
      expect(source.install).toHaveBeenCalledTimes(1);
    }
  );

  it('leaves failed auto installs eligible for retry and does not report completion', async () => {
    const source = {
      getInstalledDatabases: () => [installed],
      fetchManifest: jest.fn(async () => ({ databases: [available()] })),
      install: jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(installed),
    };
    const applied = jest.fn();
    const service = new FoodDatabaseUpdateService(
      source,
      memoryStorage(),
      () => 1000,
      null,
      applied
    );
    await expect(service.check('auto')).rejects.toThrow('offline');
    expect(applied).not.toHaveBeenCalled();
    expect(mockRefreshStores).not.toHaveBeenCalled();
    await service.check('auto');
    expect(source.install).toHaveBeenCalledTimes(2);
    expect(applied).toHaveBeenCalledTimes(1);
  });
});
