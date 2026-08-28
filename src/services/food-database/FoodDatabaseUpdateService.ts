import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { readWebStorageValue, writeWebStorageValue } from '@/stores/webStorage';
import type { InstalledFoodDatabase } from '@/types';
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

interface FoodDatabaseUpdateSource {
  getInstalledDatabases(): InstalledFoodDatabase[];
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

  constructor(
    private readonly source: FoodDatabaseUpdateSource = new BrandedFoodDatabaseService(),
    private readonly storage: FoodDatabaseUpdateStorage = deviceStorage,
    private readonly now: () => number = Date.now
  ) {}

  check(): Promise<{ updates: FoodDatabaseUpdate[]; skipped: boolean }> {
    if (this.checkInFlight) return this.checkInFlight;
    this.checkInFlight = this.performCheck().finally(() => {
      this.checkInFlight = null;
    });
    return this.checkInFlight;
  }

  private async performCheck(): Promise<{ updates: FoodDatabaseUpdate[]; skipped: boolean }> {
    const status = readStatus(await this.storage.read().catch(() => null));
    const now = this.now();
    if (
      (status.lastCheckedAt !== null &&
        now - status.lastCheckedAt < FOOD_DATABASE_UPDATE_CHECK_INTERVAL_MS) ||
      (status.snoozedUntil !== null && now < status.snoozedUntil)
    ) {
      return { updates: [], skipped: true };
    }

    const installed = this.source.getInstalledDatabases();
    if (installed.length === 0) return { updates: [], skipped: false };

    const manifest = await this.source.fetchManifest({ forceRefresh: true });
    const updates = installed.flatMap((database): FoodDatabaseUpdate[] => {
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
    await this.storage
      .write(JSON.stringify({ ...status, lastCheckedAt: now }))
      .catch(() => undefined);
    const dismissed = new Set(status.dismissedUpdates);
    return {
      updates: updates.filter((update) => !dismissed.has(updateKey(update))),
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
