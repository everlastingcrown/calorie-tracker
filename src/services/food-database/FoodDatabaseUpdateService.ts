import { refreshStoresAfterDatasetCommit } from '@/stores/refreshAfterDatasetCommit';
import { usePreferencesStore, type DatasetUpdateStrategy } from '@/stores/preferencesStore';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';
import type { InstalledFoodDatabase } from '@/types';
import { BUNDLED_FOOD_SEED_DATABASE_ID } from '@/data/foodSeedMetadata';
import {
  FoodSeedVersionService,
  latestVerifiedFoodSeedVersion,
  isFoodSeedVersionSupported,
  type FoodSeedVersion,
  type FoodSeedVersionIndex,
} from '@/services/food-seed/FoodSeedVersionService';
import type { BrandedFoodDatabaseManifestItem } from './BrandedFoodDatabaseService';
import { BrandedFoodDatabaseService } from './BrandedFoodDatabaseService';

export const FOOD_DATABASE_UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const FOOD_DATABASE_UPDATE_STATUS_KEY = 'food-database-update-status';

export interface FoodDatabaseUpdate {
  databaseId: string;
  countryName: string;
  installedVersion: string;
  availableVersion: string;
}

interface FoodDatabaseUpdateStatus {
  lastCheckedAt: number | null;
  snoozedUntil: number | null;
  dismissedUpdates: string[];
}

export interface FoodDatabaseUpdateStorage {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
}

interface FoodSeedUpdateSource {
  installedVersionId(): string | null;
  installVersion?(version: FoodSeedVersion): Promise<boolean>;
  fetchIndex(options: { forceRefresh: boolean }): Promise<FoodSeedVersionIndex>;
}

interface FoodDatabaseUpdateSource {
  getInstalledDatabases(): InstalledFoodDatabase[];
  install?(item: BrandedFoodDatabaseManifestItem): Promise<InstalledFoodDatabase>;
  fetchManifest(options: { forceRefresh: boolean }): Promise<{
    databases: BrandedFoodDatabaseManifestItem[];
  }>;
}

const EMPTY_STATUS: FoodDatabaseUpdateStatus = {
  lastCheckedAt: null,
  snoozedUntil: null,
  dismissedUpdates: [],
};

const deviceStorage: FoodDatabaseUpdateStorage = {
  async read() {
    if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
      return readWebStorageValue(FOOD_DATABASE_UPDATE_STATUS_KEY);
    }
    return SecureStore.getItemAsync(FOOD_DATABASE_UPDATE_STATUS_KEY);
  },
  async write(value) {
    if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
      writeWebStorageValue(FOOD_DATABASE_UPDATE_STATUS_KEY, value);
      return;
    }
    await SecureStore.setItemAsync(FOOD_DATABASE_UPDATE_STATUS_KEY, value);
  },
};

function readStatus(raw: string | null): FoodDatabaseUpdateStatus {
  if (!raw) return EMPTY_STATUS;
  try {
    const parsed = JSON.parse(raw) as Partial<FoodDatabaseUpdateStatus>;
    return {
      lastCheckedAt:
        typeof parsed.lastCheckedAt === 'number' && Number.isFinite(parsed.lastCheckedAt)
          ? parsed.lastCheckedAt
          : null,
      snoozedUntil:
        typeof parsed.snoozedUntil === 'number' && Number.isFinite(parsed.snoozedUntil)
          ? parsed.snoozedUntil
          : null,
      dismissedUpdates: Array.isArray(parsed.dismissedUpdates)
        ? parsed.dismissedUpdates.filter((value): value is string => typeof value === 'string')
        : [],
    };
  } catch {
    return EMPTY_STATUS;
  }
}

function updateKey(update: FoodDatabaseUpdate): string {
  return `${update.databaseId}:${update.availableVersion}`;
}

function releaseTime(item: BrandedFoodDatabaseManifestItem): number | null {
  if (!item.updatedAt) return null;
  const parsed = Date.parse(item.updatedAt);
  return Number.isFinite(parsed) ? parsed : null;
}

function isNewer(
  candidate: BrandedFoodDatabaseManifestItem,
  installed: InstalledFoodDatabase
): boolean {
  if (candidate.version === installed.version) return false;
  const candidateTime = releaseTime(candidate);
  const installedTime = Date.parse(installed.updatedAt);
  if (candidateTime !== null && Number.isFinite(installedTime))
    return candidateTime > installedTime;
  return candidate.version.localeCompare(installed.version, undefined, { numeric: true }) > 0;
}

function newestAvailable(
  items: BrandedFoodDatabaseManifestItem[]
): BrandedFoodDatabaseManifestItem | undefined {
  return [...items].sort((a, b) => {
    const aTime = releaseTime(a);
    const bTime = releaseTime(b);
    if (aTime !== null && bTime !== null) return bTime - aTime;
    if (aTime !== null) return -1;
    if (bTime !== null) return 1;
    return b.version.localeCompare(a.version, undefined, { numeric: true });
  })[0];
}

export class FoodDatabaseUpdateService {
  private checkInFlight: Promise<{ updates: FoodDatabaseUpdate[]; skipped: boolean }> | null = null;

  private readonly seedSource: FoodSeedUpdateSource | null;

  constructor(
    private readonly source: FoodDatabaseUpdateSource = new BrandedFoodDatabaseService(),
    private readonly storage: FoodDatabaseUpdateStorage = deviceStorage,
    private readonly now: () => number = Date.now,
    seedSource?: FoodSeedUpdateSource | null,
    private readonly onApplied: (update: FoodDatabaseUpdate) => void = () => undefined
  ) {
    this.seedSource =
      seedSource === undefined && source instanceof BrandedFoodDatabaseService
        ? new FoodSeedVersionService()
        : (seedSource ?? null);
  }

  check(
    strategy: DatasetUpdateStrategy = 'notify',
    options: { bypassDebounce?: boolean } = {}
  ): Promise<{ updates: FoodDatabaseUpdate[]; skipped: boolean }> {
    if (strategy === 'manual') return Promise.resolve({ updates: [], skipped: true });
    if (this.checkInFlight) {
      // A strategy change must run under the new strategy after the current check finishes.
      if (options.bypassDebounce) {
        return this.checkInFlight.catch(() => undefined).then(() => this.check(strategy, options));
      }
      return this.checkInFlight;
    }
    this.checkInFlight = this.performCheck(strategy, options.bypassDebounce ?? false).finally(
      () => {
        this.checkInFlight = null;
      }
    );
    return this.checkInFlight;
  }

  private async performCheck(
    strategy: DatasetUpdateStrategy,
    bypassDebounce: boolean
  ): Promise<{ updates: FoodDatabaseUpdate[]; skipped: boolean }> {
    const status = readStatus(await this.storage.read().catch(() => null));
    const now = this.now();
    if (
      (!bypassDebounce &&
        status.lastCheckedAt !== null &&
        now - status.lastCheckedAt < FOOD_DATABASE_UPDATE_CHECK_INTERVAL_MS) ||
      (strategy === 'notify' && status.snoozedUntil !== null && now < status.snoozedUntil)
    ) {
      return { updates: [], skipped: true };
    }

    const installed = this.source.getInstalledDatabases();
    const [manifest, seedIndex] = await Promise.all([
      installed.length > 0
        ? this.source.fetchManifest({ forceRefresh: true })
        : Promise.resolve({ databases: [] }),
      this.seedSource?.installedVersionId()
        ? this.seedSource.fetchIndex({ forceRefresh: true })
        : Promise.resolve(null),
    ]);
    const brandedUpdates = installed.flatMap((database): FoodDatabaseUpdate[] => {
      const latest = newestAvailable(
        manifest.databases.filter((candidate) => candidate.id === database.id)
      );
      if (!latest || !isNewer(latest, database)) return [];
      return [
        {
          databaseId: database.id,
          countryName: database.countryName,
          installedVersion: database.version,
          availableVersion: latest.version,
        },
      ];
    });
    const installedSeedVersion = this.seedSource?.installedVersionId() ?? null;
    const latestSeedVersion = seedIndex
      ? latestVerifiedFoodSeedVersion({
          ...seedIndex,
          versions: seedIndex.versions.filter(isFoodSeedVersionSupported),
        })
      : null;
    const installedSeed = seedIndex?.versions.find(
      (version) => version.versionId === installedSeedVersion
    );
    const seedIsNewer =
      !!latestSeedVersion &&
      latestSeedVersion.versionId !== installedSeedVersion &&
      (installedSeed
        ? Date.parse(latestSeedVersion.runAt) > Date.parse(installedSeed.runAt)
        : latestSeedVersion.versionId.localeCompare(installedSeedVersion ?? '', undefined, {
            numeric: true,
          }) > 0);
    const updates: FoodDatabaseUpdate[] = [
      ...brandedUpdates,
      ...(seedIsNewer && latestSeedVersion
        ? [
            {
              databaseId: BUNDLED_FOOD_SEED_DATABASE_ID,
              countryName: 'Bundled food seed',
              installedVersion: installedSeed?.semver ?? installedSeedVersion ?? 'unknown',
              availableVersion: latestSeedVersion.semver,
            },
          ]
        : []),
    ];
    if (strategy === 'auto') {
      // Use the exact validated release detected above; never install an uninstalled country.
      // Notification snoozes/dismissals do not suppress automatic installation.
      for (const update of updates) {
        if (update.databaseId === BUNDLED_FOOD_SEED_DATABASE_ID && latestSeedVersion) {
          if (!this.seedSource?.installVersion) throw new Error('Seed installer is unavailable.');
          const applied = await this.seedSource.installVersion(latestSeedVersion);
          usePreferencesStore.getState().setFoodSeedVersionPreference(latestSeedVersion.versionId);
          if (!applied) continue;
        } else {
          const candidate = manifest.databases.find(
            (item) => item.id === update.databaseId && item.version === update.availableVersion
          );
          if (!candidate || !this.source.install)
            throw new Error('Database installer is unavailable.');
          await this.source.install(candidate);
        }
        refreshStoresAfterDatasetCommit();
        this.onApplied(update);
      }
    }
    await this.storage
      .write(JSON.stringify({ ...status, lastCheckedAt: now }))
      .catch(() => undefined);
    const dismissed = new Set(status.dismissedUpdates);
    return {
      updates:
        strategy === 'auto' ? [] : updates.filter((update) => !dismissed.has(updateKey(update))),
      skipped: false,
    };
  }

  async remindLater(): Promise<void> {
    const status = readStatus(await this.storage.read().catch(() => null));
    await this.storage
      .write(
        JSON.stringify({
          ...status,
          snoozedUntil: this.now() + FOOD_DATABASE_UPDATE_CHECK_INTERVAL_MS,
        })
      )
      .catch(() => undefined);
  }

  async dismiss(updates: FoodDatabaseUpdate[]): Promise<void> {
    const status = readStatus(await this.storage.read().catch(() => null));
    await this.storage
      .write(
        JSON.stringify({
          ...status,
          dismissedUpdates: [...new Set([...status.dismissedUpdates, ...updates.map(updateKey)])],
        })
      )
      .catch(() => undefined);
  }
}
