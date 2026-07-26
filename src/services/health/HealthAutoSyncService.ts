import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { getExistingGoogleNativeAccessToken } from '@/services/auth/GoogleNativeAuthService';
import { useBurnStore } from '@/stores/burnStore';
import { localDateString } from '@/utils/date';
import { GoogleFitWebService } from './GoogleFitWebService';
import { GarminHealthService, type GarminOAuthConfig } from './GarminHealthService';
import { getActiveHealthProvider, type HealthSyncProvider } from './ActiveHealthProviderStore';
import { healthService, type IHealthService } from './index';
import type { BurnEntry, HealthReading } from '@/types';

const GOOGLE_FIT_SCOPES = ['https://www.googleapis.com/auth/fitness.activity.read'];
const AUTO_SYNC_STATUS_KEY = 'health-auto-sync-status';
export const HEALTH_AUTO_SYNC_INTERVAL_MS = 10 * 60 * 1000;

interface GoogleOAuthConfig {
  webClientId?: string;
  iosClientId?: string;
}

interface HealthAutoSyncStatus {
  lastAttemptedAt: string | null;
}

interface SyncProviderResult {
  provider: HealthSyncProvider;
  attempted: boolean;
  imported: boolean;
  error: string | null;
}

export interface HealthAutoSyncResult {
  skipped: boolean;
  results: SyncProviderResult[];
}

export interface HealthAutoSyncOptions {
  force?: boolean;
}

function getGoogleOAuthConfig(): GoogleOAuthConfig {
  const extra = Constants.expoConfig?.extra as { googleOAuth?: GoogleOAuthConfig } | undefined;
  return extra?.googleOAuth ?? {};
}

function getGarminOAuthConfig(): GarminOAuthConfig {
  const extra = Constants.expoConfig?.extra as { garminOAuth?: GarminOAuthConfig } | undefined;
  return extra?.garminOAuth ?? {};
}

function shouldSync(status: HealthAutoSyncStatus, now: Date): boolean {
  if (!status.lastAttemptedAt) return true;
  return now.getTime() - new Date(status.lastAttemptedAt).getTime() >= HEALTH_AUTO_SYNC_INTERVAL_MS;
}

async function readAutoSyncStatus(): Promise<HealthAutoSyncStatus> {
  try {
    const stored = await SecureStore.getItemAsync(AUTO_SYNC_STATUS_KEY);
    if (!stored) return { lastAttemptedAt: null };
    return { lastAttemptedAt: null, ...(JSON.parse(stored) as Partial<HealthAutoSyncStatus>) };
  } catch {
    return { lastAttemptedAt: null };
  }
}

async function writeAutoSyncStatus(status: HealthAutoSyncStatus): Promise<void> {
  try {
    await SecureStore.setItemAsync(AUTO_SYNC_STATUS_KEY, JSON.stringify(status));
  } catch {
    // Auto-sync must never make app startup depend on status persistence.
  }
}

async function importReadings(
  date: string,
  readings: HealthReading[],
  force: boolean
): Promise<boolean> {
  return Boolean(useBurnStore.getState().importHealthReadings(date, readings, { force }));
}

function importActivityEntries(entries: BurnEntry[], force: boolean): boolean {
  return useBurnStore.getState().importHealthBurnEntries(entries, { force }).length > 0;
}

export class HealthAutoSyncService {
  constructor(
    private googleFitService = new GoogleFitWebService(),
    private garminService = new GarminHealthService(getGarminOAuthConfig()),
    private nativeHealthService: IHealthService | null = healthService,
    private platform: typeof Platform.OS = Platform.OS
  ) {}

  async syncConnectedHealthApps(
    options: HealthAutoSyncOptions = {}
  ): Promise<HealthAutoSyncResult> {
    if (this.platform === 'web') {
      return { skipped: false, results: [] };
    }

    const now = new Date();
    const status = await readAutoSyncStatus();
    if (!options.force && !shouldSync(status, now)) {
      return { skipped: true, results: [] };
    }

    const date = localDateString(now);
    const activeProvider = await this.resolveActiveProvider();
    const force = Boolean(options.force);
    const results =
      activeProvider === 'garmin'
        ? [await this.syncGarmin(date, force)]
        : activeProvider === 'health_connect'
          ? [await this.syncHealthConnect(date, force)]
          : [await this.syncGoogleFit(date, force)];
    const attempted = results.some((result) => result.attempted);

    if (attempted) {
      await writeAutoSyncStatus({ lastAttemptedAt: now.toISOString() });
    }

    return { skipped: false, results };
  }

  private async resolveActiveProvider(): Promise<HealthSyncProvider> {
    const activeProvider = await getActiveHealthProvider();
    if (activeProvider) return activeProvider;

    const garminStatus = await this.garminService.getStatus();
    if (garminStatus.connected) return 'garmin';

    if (this.platform !== 'android') {
      const garminToken = await this.garminService.getStoredToken();
      if (garminToken) return 'garmin';
    }

    return 'google_fit';
  }

  private async syncGoogleFit(date: string, force: boolean): Promise<SyncProviderResult> {
    if (this.platform === 'web') {
      return { provider: 'google_fit', attempted: false, imported: false, error: null };
    }

    try {
      const token = await getExistingGoogleNativeAccessToken(
        getGoogleOAuthConfig(),
        GOOGLE_FIT_SCOPES
      );
      if (!token) {
        return { provider: 'google_fit', attempted: false, imported: false, error: null };
      }

      const readings = await this.googleFitService.getCaloriesBurned(token.accessToken, date);
      return {
        provider: 'google_fit',
        attempted: true,
        imported: await importReadings(date, readings, force),
        error: null,
      };
    } catch (error) {
      return {
        provider: 'google_fit',
        attempted: true,
        imported: false,
        error: error instanceof Error ? error.message : 'Google Fit auto sync failed.',
      };
    }
  }

  private async syncGarmin(date: string, force: boolean): Promise<SyncProviderResult> {
    try {
      if (this.platform === 'android') {
        const status = await this.garminService.getStatus();
        if (!status.connected || !this.nativeHealthService) {
          return { provider: 'garmin', attempted: false, imported: false, error: null };
        }

        const readings = await this.nativeHealthService.getCaloriesBurned(date, {
          preferredSource: 'garmin',
        });
        const imported = await importReadings(date, readings, force);
        await this.garminService.markSynced();
        return { provider: 'garmin', attempted: true, imported, error: null };
      }

      const token = (await this.garminService.getStoredToken())?.accessToken;
      if (!token) {
        return { provider: 'garmin', attempted: false, imported: false, error: null };
      }

      const [readings, activities] = await Promise.all([
        this.garminService.getCaloriesBurned(token, date),
        this.garminService.getActivityBurnEntries(token, date),
      ]);
      const importedDaily = await importReadings(date, readings, force);
      const importedActivities = importActivityEntries(activities, force);
      await this.garminService.markSynced();
      return {
        provider: 'garmin',
        attempted: true,
        imported: importedDaily || importedActivities,
        error: null,
      };
    } catch (error) {
      await this.garminService.markError(error);
      return {
        provider: 'garmin',
        attempted: true,
        imported: false,
        error: error instanceof Error ? error.message : 'Garmin auto sync failed.',
      };
    }
  }

  private async syncHealthConnect(date: string, force: boolean): Promise<SyncProviderResult> {
    if (this.platform !== 'android' || !this.nativeHealthService) {
      return {
        provider: 'health_connect',
        attempted: true,
        imported: false,
        error: 'Health Connect is only available on Android.',
      };
    }

    try {
      if (!(await this.nativeHealthService.isAvailable())) {
        return {
          provider: 'health_connect',
          attempted: true,
          imported: false,
          error: 'Health Connect is unavailable on this device.',
        };
      }
      const readings = await this.nativeHealthService.getCaloriesBurned(date);
      return {
        provider: 'health_connect',
        attempted: true,
        imported: await importReadings(date, readings, force),
        error: null,
      };
    } catch (error) {
      return {
        provider: 'health_connect',
        attempted: true,
        imported: false,
        error: error instanceof Error ? error.message : 'Health Connect sync failed.',
      };
    }
  }
}

export function startHealthAutoSync(): () => void {
  const service = new HealthAutoSyncService();
  void service.syncConnectedHealthApps();

  const intervalId = setInterval(() => {
    void service.syncConnectedHealthApps();
  }, HEALTH_AUTO_SYNC_INTERVAL_MS);

  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void service.syncConnectedHealthApps();
    }
  });

  return () => {
    clearInterval(intervalId);
    subscription.remove();
  };
}
