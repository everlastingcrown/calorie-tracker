import { AppState, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useBurnStore } from '@/stores/burnStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useTargetsStore } from '@/stores/targetsStore';
import { dateOffset, localDateString } from '@/utils/date';
import { getActiveHealthProvider, type HealthSyncProvider } from './ActiveHealthProviderStore';
import { healthService, type IHealthService } from './index';
import type { HealthReading } from '@/types';

const AUTO_SYNC_STATUS_KEY = 'health-auto-sync-status';
export const HEALTH_AUTO_SYNC_INTERVAL_MS = 10 * 60 * 1000;
export const HEALTH_APP_OPEN_DEBOUNCE_MS = 2 * 60 * 1000;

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
  minimumIntervalMs?: number;
}

let syncInFlight: Promise<HealthAutoSyncResult> | null = null;

function shouldSync(status: HealthAutoSyncStatus, now: Date, minimumIntervalMs: number): boolean {
  if (!status.lastAttemptedAt) return true;
  return now.getTime() - new Date(status.lastAttemptedAt).getTime() >= minimumIntervalMs;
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

export class HealthAutoSyncService {
  constructor(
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
    const minimumIntervalMs = options.minimumIntervalMs ?? HEALTH_AUTO_SYNC_INTERVAL_MS;
    if (!options.force && !shouldSync(status, now, minimumIntervalMs)) {
      return { skipped: true, results: [] };
    }

    if (syncInFlight) return syncInFlight;

    const sync = this.performSync(now, Boolean(options.force));
    syncInFlight = sync;
    try {
      return await sync;
    } finally {
      if (syncInFlight === sync) syncInFlight = null;
    }
  }

  private async performSync(now: Date, force: boolean): Promise<HealthAutoSyncResult> {
    const date = localDateString(now);
    const activeProvider = await getActiveHealthProvider();
    const results = activeProvider
      ? [await this.syncNativeHealth(activeProvider, [date, dateOffset(date, -1)], force)]
      : [];
    const attempted = results.some((result) => result.attempted);

    if (attempted) {
      await writeAutoSyncStatus({ lastAttemptedAt: now.toISOString() });
    }

    return { skipped: false, results };
  }

  private async syncNativeHealth(
    provider: HealthSyncProvider,
    dates: string[],
    force: boolean
  ): Promise<SyncProviderResult> {
    const expectedPlatform = provider === 'health_connect' ? 'android' : 'ios';
    const providerLabel = provider === 'health_connect' ? 'Health Connect' : 'Apple Health';
    if (this.platform !== expectedPlatform || !this.nativeHealthService) {
      return {
        provider,
        attempted: true,
        imported: false,
        error: `${providerLabel} is only available on ${expectedPlatform === 'android' ? 'Android' : 'iOS'}.`,
      };
    }

    try {
      if (!(await this.nativeHealthService.isAvailable())) {
        return {
          provider,
          attempted: true,
          imported: false,
          error: `${providerLabel} is unavailable on this device.`,
        };
      }
      usePreferencesStore.getState().loadPreferences();
      const dataOrigin = usePreferencesStore.getState().preferences.preferredHealthSource;
      let imported = false;
      for (const date of dates) {
        const readings = await this.nativeHealthService.getCaloriesBurned(date, { dataOrigin });
        imported = (await importReadings(date, readings, force)) || imported;
      }
      return {
        provider,
        attempted: true,
        imported,
        error: null,
      };
    } catch (error) {
      return {
        provider,
        attempted: true,
        imported: false,
        error: error instanceof Error ? error.message : `${providerLabel} sync failed.`,
      };
    }
  }
}

export function startHealthAutoSync(): () => void {
  const service = new HealthAutoSyncService();
  const syncOnOpen = () =>
    service.syncConnectedHealthApps({ minimumIntervalMs: HEALTH_APP_OPEN_DEBOUNCE_MS });
  void syncOnOpen();

  const intervalId = setInterval(() => {
    void service.syncConnectedHealthApps();
  }, HEALTH_AUTO_SYNC_INTERVAL_MS);

  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      void syncOnOpen();
    }
  });
  const unsubscribeTargetChanges = useTargetsStore.subscribe((state, previousState) => {
    if (state.targetRevision !== previousState.targetRevision) {
      void service.syncConnectedHealthApps({ force: true });
    }
  });

  return () => {
    clearInterval(intervalId);
    subscription.remove();
    unsubscribeTargetChanges();
  };
}
