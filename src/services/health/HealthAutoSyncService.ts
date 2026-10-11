import type { BurnEntry, HealthReading } from '@/types';
import { AppState, InteractionManager, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useInAppNotificationStore } from '@/stores/inAppNotificationStore';
import { useBurnStore } from '@/stores/burnStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useTargetsStore } from '@/stores/targetsStore';
import { dateOffset, localDateString } from '@/utils/date';
import { getActiveHealthProvider, type HealthSyncProvider } from './ActiveHealthProviderStore';
import { healthService, type IHealthService } from './index';

export const HEALTH_EMPTY_READ_MESSAGE =
  'No calorie data returned. Check or re-grant health permissions and try again.';

function hasUsableCalories(date: string, readings: HealthReading[]): boolean {
  return readings.some(
    (reading) =>
      reading.date === date &&
      (reading.type === 'active_calories' || reading.type === 'total_calories') &&
      Number.isFinite(reading.value) &&
      reading.value !== 0
  );
}

const AUTO_SYNC_STATUS_KEY = 'health-auto-sync-status';
export const HEALTH_AUTO_SYNC_INTERVAL_MS = 10 * 60 * 1000;
export const HEALTH_SYNC_LOOKBACK_DAYS = 30;

interface HealthAutoSyncStatus {
  lastAttemptedAt: string | null;
  // Device-only query bookkeeping; imported burn entries remain the source of truth.
  completion?: {
    provider: HealthSyncProvider;
    dataOrigin: string | null;
    dates: string[];
  };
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
  freshAfterInFlight?: boolean;
  minimumIntervalMs?: number;
  onProgress?: (completedDays: number, totalDays: number) => void;
}

let syncInFlight: Promise<HealthAutoSyncResult> | null = null;

function shouldSync(status: HealthAutoSyncStatus, now: Date, minimumIntervalMs: number): boolean {
  if (!status.lastAttemptedAt) return true;
  return now.getTime() - new Date(status.lastAttemptedAt).getTime() >= minimumIntervalMs;
}

function syncDates(today: string, days: number): string[] {
  return Array.from({ length: days }, (_, index) => dateOffset(today, -index));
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

export class HealthAutoSyncService {
  constructor(
    private nativeHealthService: IHealthService | null = healthService,
    private platform: typeof Platform.OS = Platform.OS
  ) {}

  async canSyncDay(entry: BurnEntry): Promise<boolean> {
    if (!entry.sourceType?.startsWith('synced_') || !entry.id.startsWith('health-')) return false;
    const provider = await getActiveHealthProvider();
    const entryProvider = entry.sourceName?.includes('Apple Health')
      ? 'apple_health'
      : 'health_connect';
    if (
      provider !== entryProvider ||
      this.platform !== (provider === 'apple_health' ? 'ios' : 'android')
    )
      return false;
    if (!this.nativeHealthService || !(await this.nativeHealthService.isAvailable())) return false;
    // HealthKit deliberately does not expose read authorization status. The saved
    // connection is only set after the user completes the authorization flow.
    return this.nativeHealthService.hasPermissions
      ? this.nativeHealthService.hasPermissions()
      : true;
  }

  async syncDay(entry: BurnEntry): Promise<void> {
    if (!(await this.canSyncDay(entry)))
      throw new Error('Health integration is disconnected or not authorized.');
    usePreferencesStore.getState().loadPreferences();
    const dataOrigin = usePreferencesStore.getState().preferences.preferredHealthSource;
    const readings = await this.nativeHealthService!.getCaloriesBurned(entry.date, { dataOrigin });
    // An empty response can mean denied HealthKit access. Preserve the previous
    // snapshot rather than deleting it when there is no usable calorie reading.
    if (!hasUsableCalories(entry.date, readings)) {
      throw new Error(HEALTH_EMPTY_READ_MESSAGE);
    }
    useBurnStore.getState().importHealthReadings(entry.date, readings, { force: true });
  }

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

    if (syncInFlight) {
      if (!options.freshAfterInFlight && !options.force) return syncInFlight;
      // A source change must read the newly saved origin after an older sync completes.
      await syncInFlight;
    }

    const sync = this.performSync(now, Boolean(options.force), status, options.onProgress);
    syncInFlight = sync;
    try {
      return await sync;
    } finally {
      if (syncInFlight === sync) syncInFlight = null;
    }
  }

  private async performSync(
    now: Date,
    force: boolean,
    status: HealthAutoSyncStatus,
    onProgress?: HealthAutoSyncOptions['onProgress']
  ): Promise<HealthAutoSyncResult> {
    const date = localDateString(now);
    const activeProvider = await getActiveHealthProvider();
    const results = activeProvider
      ? [
          await this.syncNativeHealth(
            activeProvider,
            syncDates(date, HEALTH_SYNC_LOOKBACK_DAYS),
            status,
            force,
            onProgress
          ),
        ]
      : [];
    const attempted = results.some((result) => result.attempted);

    if (attempted) {
      await writeAutoSyncStatus({ ...status, lastAttemptedAt: now.toISOString() });
    }

    return { skipped: false, results };
  }

  private async syncNativeHealth(
    provider: HealthSyncProvider,
    dates: string[],
    status: HealthAutoSyncStatus,
    force: boolean,
    onProgress?: HealthAutoSyncOptions['onProgress']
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
      if (
        this.nativeHealthService.hasPermissions &&
        !(await this.nativeHealthService.hasPermissions())
      ) {
        return {
          provider,
          attempted: false,
          imported: false,
          error: force
            ? `${providerLabel} permissions are missing. Check permissions, then retry.`
            : null,
        };
      }
      usePreferencesStore.getState().loadPreferences();
      const dataOrigin = usePreferencesStore.getState().preferences.preferredHealthSource;
      const completion = status.completion;
      const completedDates = new Set(
        completion?.provider === provider &&
          completion.dataOrigin === dataOrigin &&
          Array.isArray(completion.dates)
          ? completion.dates.filter((date) => dates.includes(date))
          : []
      );
      const storedTotals = new Set(
        useBurnStore
          .getState()
          .getEntriesByDateRange(dates[dates.length - 1], dates[0])
          .filter(
            (entry) =>
              entry.id.startsWith('health-') &&
              entry.sourceType === 'synced_total_calories' &&
              Number.isFinite(entry.caloriesBurned) &&
              entry.caloriesBurned !== 0
          )
          .map((entry) => entry.date)
      );
      const pendingDates = dates.filter(
        (date) => force || date === dates[0] || !completedDates.has(date) || !storedTotals.has(date)
      );
      status.completion = { provider, dataOrigin, dates: Array.from(completedDates) };
      let imported = false;
      let emptyRead = false;
      onProgress?.(0, pendingDates.length);
      for (const [index, date] of pendingDates.entries()) {
        // Invalidate before reading so failures and empty responses remain retryable.
        completedDates.delete(date);
        status.completion.dates = Array.from(completedDates);
        const readings = await this.nativeHealthService.getCaloriesBurned(date, { dataOrigin });
        // HealthKit cannot distinguish denied access from a day without samples.
        // Apply the manual-sync policy before the store can replace a snapshot.
        if (!hasUsableCalories(date, readings)) {
          if (!emptyRead && !force) {
            // The existing notification store deduplicates this warning per session.
            useInAppNotificationStore.getState().notify({
              id: `health-sync-empty:${provider}`,
              title: `${providerLabel} sync needs attention`,
              message: HEALTH_EMPTY_READ_MESSAGE,
            });
          }
          emptyRead = true;
          onProgress?.(index + 1, pendingDates.length);
          continue;
        }
        const entry = useBurnStore.getState().importHealthReadings(date, readings, { force });
        imported = Boolean(entry) || imported;
        // Today is still changing. Active-only fallback may later acquire total calories.
        if (date !== dates[0] && entry?.sourceType === 'synced_total_calories') {
          completedDates.add(date);
          status.completion.dates = Array.from(completedDates);
        }
        onProgress?.(index + 1, pendingDates.length);
      }
      return {
        provider,
        attempted: true,
        imported,
        error: emptyRead ? HEALTH_EMPTY_READ_MESSAGE : null,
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
  let appState = AppState.currentState;
  let pendingOpen: ReturnType<typeof InteractionManager.runAfterInteractions> | undefined;
  const syncOnOpen = () => {
    pendingOpen?.cancel();
    pendingOpen = InteractionManager.runAfterInteractions(() => {
      pendingOpen = undefined;
      // An open must refresh today even if a sync just ran. Historical complete
      // days are still skipped; force is reserved for the manual resync path.
      void service.syncConnectedHealthApps({ minimumIntervalMs: 0 }).catch(() => undefined);
    });
  };
  if (appState === 'active' || appState == null) syncOnOpen();

  const intervalId = setInterval(() => {
    void service.syncConnectedHealthApps();
  }, HEALTH_AUTO_SYNC_INTERVAL_MS);

  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active' && appState !== 'active') syncOnOpen();
    if (state !== 'active') {
      pendingOpen?.cancel();
      pendingOpen = undefined;
    }
    appState = state;
  });
  const unsubscribeTargetChanges = useTargetsStore.subscribe((state, previousState) => {
    if (state.targetRevision !== previousState.targetRevision) {
      void service.syncConnectedHealthApps({ force: true });
    }
  });

  return () => {
    pendingOpen?.cancel();
    clearInterval(intervalId);
    subscription.remove();
    unsubscribeTargetChanges();
  };
}
