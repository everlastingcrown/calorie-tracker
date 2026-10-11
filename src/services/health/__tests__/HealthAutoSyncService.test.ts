const mockNotify = jest.fn();
jest.mock('@/stores/inAppNotificationStore', () => ({
  useInAppNotificationStore: { getState: () => ({ notify: mockNotify }) },
}));

jest.mock('react-native', () => ({
  AppState: {
    currentState: 'active',
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  InteractionManager: { runAfterInteractions: jest.fn() },
  Platform: { OS: 'android' },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('@/stores/burnStore', () => ({
  useBurnStore: {
    getState: jest.fn(),
  },
}));

jest.mock('@/services/widget/CalorieWidget', () => ({
  refreshAndroidCalorieWidget: jest.fn(),
}));

jest.mock('@/stores/storageRepositories', () => ({
  createTargetStorage: jest.fn(() => ({
    save: jest.fn(),
    findCurrent: jest.fn(() => null),
    hasAny: jest.fn(() => false),
  })),
}));

const mockLoadPreferences = jest.fn();
const mockPreferences = { preferredHealthSource: null as string | null };
jest.mock('@/stores/preferencesStore', () => ({
  usePreferencesStore: {
    getState: jest.fn(() => ({
      loadPreferences: mockLoadPreferences,
      preferences: mockPreferences,
    })),
  },
}));

jest.mock('../index', () => ({
  healthService: null,
}));

import * as SecureStore from 'expo-secure-store';
import { AppState, InteractionManager } from 'react-native';
import { useBurnStore } from '@/stores/burnStore';
import { useTargetsStore } from '@/stores/targetsStore';
import {
  HEALTH_EMPTY_READ_MESSAGE,
  HEALTH_AUTO_SYNC_INTERVAL_MS,
  HEALTH_SYNC_LOOKBACK_DAYS,
  HealthAutoSyncService,
  startHealthAutoSync,
} from '../HealthAutoSyncService';

const nativeHealthService = {
  isAvailable: jest.fn(),
  hasPermissions: jest.fn(),
  requestPermissions: jest.fn(),
  disconnect: jest.fn(),
  getDataOrigins: jest.fn(),
  getCaloriesBurned: jest.fn(),
};

describe('HealthAutoSyncService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-06-02T12:00:00.000Z'));
    mockPreferences.preferredHealthSource = null;
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    nativeHealthService.isAvailable.mockResolvedValue(true);
    nativeHealthService.hasPermissions.mockResolvedValue(true);
    AppState.currentState = 'active';
    (InteractionManager.runAfterInteractions as jest.Mock).mockImplementation((callback) => {
      const timer = setTimeout(callback, 0);
      return { cancel: () => clearTimeout(timer) };
    });
    nativeHealthService.getCaloriesBurned.mockImplementation(async (date: string) => [
      { type: 'total_calories', value: 220, date, source: 'Health Connect' },
    ]);
    (useBurnStore.getState as jest.Mock).mockReturnValue({
      getEntriesByDateRange: jest.fn(() => []),
      importHealthReadings: jest.fn(() => ({ id: 'health-health-connect-2026-06-02' })),
    });
    useTargetsStore.setState({ targetRevision: 0 });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('skips background syncs until the 10 minute interval has elapsed', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === 'health-auto-sync-status') {
        return JSON.stringify({ lastAttemptedAt: '2026-06-02T11:55:01.000Z' });
      }
      return 'health_connect';
    });

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps();

    expect(result).toEqual({ skipped: true, results: [] });
  });

  it('bypasses the scheduled interval for an app-open sync', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === 'health-auto-sync-status') {
        return JSON.stringify({ lastAttemptedAt: '2026-06-02T11:55:00.000Z' });
      }
      return 'health_connect';
    });

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ minimumIntervalMs: 0 });

    expect(result.skipped).toBe(false);
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(HEALTH_SYNC_LOOKBACK_DAYS);
  });

  it('refreshes on app open even when the last sync was within two minutes', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === 'health-auto-sync-status') {
        return JSON.stringify({ lastAttemptedAt: '2026-06-02T11:59:00.001Z' });
      }
      return 'health_connect';
    });

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ minimumIntervalMs: 0 });

    expect(result.skipped).toBe(false);
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(30);
  });

  it('returns safely without native credential storage on web', async () => {
    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'web'
    ).syncConnectedHealthApps({ force: true });

    expect(result).toEqual({ skipped: false, results: [] });
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
  });

  it('silently skips missing permissions without reading or updating completion', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : null
    );
    nativeHealthService.hasPermissions.mockResolvedValue(false);

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ minimumIntervalMs: 0 });

    expect(result.results).toEqual([
      { provider: 'health_connect', attempted: false, imported: false, error: null },
    ]);
    expect(nativeHealthService.getCaloriesBurned).not.toHaveBeenCalled();
    expect(nativeHealthService.requestPermissions).not.toHaveBeenCalled();
    expect(SecureStore.setItemAsync).not.toHaveBeenCalledWith(
      'health-auto-sync-status',
      expect.any(String)
    );
    expect(useBurnStore.getState().importHealthReadings).not.toHaveBeenCalled();

    const manual = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ force: true });
    expect(manual.results[0].error).toContain('permissions are missing');
    expect(nativeHealthService.getCaloriesBurned).not.toHaveBeenCalled();
  });

  it('does not sync until Health Connect is connected', async () => {
    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ force: true });

    expect(result).toEqual({ skipped: false, results: [] });
    expect(nativeHealthService.getCaloriesBurned).not.toHaveBeenCalled();
  });

  it('uses a thirty-day window for the first sync after install', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : null
    );
    const onProgress = jest.fn();

    await new HealthAutoSyncService(nativeHealthService, 'android').syncConnectedHealthApps({
      onProgress,
    });

    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(HEALTH_SYNC_LOOKBACK_DAYS);
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenNthCalledWith(1, '2026-06-02', {
      dataOrigin: null,
    });
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenLastCalledWith('2026-05-04', {
      dataOrigin: null,
    });
    expect(onProgress).toHaveBeenNthCalledWith(1, 0, HEALTH_SYNC_LOOKBACK_DAYS);
    expect(onProgress).toHaveBeenLastCalledWith(
      HEALTH_SYNC_LOOKBACK_DAYS,
      HEALTH_SYNC_LOOKBACK_DAYS
    );
  });

  it('uses a thirty-day window after a previous sync', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === 'health-auto-sync-status') {
        return JSON.stringify({ lastAttemptedAt: '2026-06-01T12:00:00.000Z' });
      }
      return 'health_connect';
    });

    await new HealthAutoSyncService(nativeHealthService, 'android').syncConnectedHealthApps({
      force: true,
    });

    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(HEALTH_SYNC_LOOKBACK_DAYS);
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenLastCalledWith('2026-05-04', {
      dataOrigin: null,
    });
  });

  it('keeps forced manual sync working with the persisted Health Connect origin', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : null
    );
    mockPreferences.preferredHealthSource = 'com.garmin.android.apps.connectmobile';

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ force: true });

    expect(mockLoadPreferences).toHaveBeenCalled();
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-02', {
      dataOrigin: 'com.garmin.android.apps.connectmobile',
    });
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-01', {
      dataOrigin: 'com.garmin.android.apps.connectmobile',
    });
    expect(result.results).toEqual([
      { provider: 'health_connect', attempted: true, imported: true, error: null },
    ]);
  });

  it.each([
    ['android', 'health_connect'],
    ['ios', 'apple_health'],
  ] as const)(
    'forces a fresh %s read after an in-flight sync when the source changes',
    async (platform, provider) => {
      (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
        key === 'active-health-sync-provider' ? provider : null
      );
      let releaseFirstRead: (() => void) | undefined;
      const firstRead = new Promise<void>((resolve) => {
        releaseFirstRead = resolve;
      });
      let firstReadStarted: (() => void) | undefined;
      const started = new Promise<void>((resolve) => {
        firstReadStarted = resolve;
      });
      nativeHealthService.getCaloriesBurned.mockImplementation(async (date: string) => {
        if (nativeHealthService.getCaloriesBurned.mock.calls.length === 1) {
          firstReadStarted?.();
          await firstRead;
        }
        return [{ type: 'total_calories', value: 220, date, source: provider }];
      });
      const service = new HealthAutoSyncService(nativeHealthService, platform);
      const firstSync = service.syncConnectedHealthApps({ force: true });
      await started;
      mockPreferences.preferredHealthSource = 'new-source';
      const sourceChangeSync = service.syncConnectedHealthApps({
        force: true,
        freshAfterInFlight: true,
      });
      releaseFirstRead?.();
      await Promise.all([firstSync, sourceChangeSync]);

      expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-02', {
        dataOrigin: 'new-source',
      });
      expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(
        HEALTH_SYNC_LOOKBACK_DAYS * 2
      );
    }
  );

  it('uses the explicit all-sources default when no origin is selected', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : null
    );

    await new HealthAutoSyncService(nativeHealthService, 'android').syncConnectedHealthApps({
      force: true,
    });

    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-02', {
      dataOrigin: null,
    });
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-01', {
      dataOrigin: null,
    });
  });

  it('re-imports the previous day from its finalized Health Connect record', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : null
    );
    const importHealthReadings = jest.fn(() => ({ id: 'health-health-connect-2026-06-01' }));
    (useBurnStore.getState as jest.Mock).mockReturnValue({
      importHealthReadings,
      getEntriesByDateRange: jest.fn(() => []),
    });
    nativeHealthService.getCaloriesBurned.mockImplementation(async (date: string) => [
      {
        type: 'total_calories',
        value: date === '2026-06-01' ? 2450 : 1200,
        date,
        source: 'Health Connect',
        endAt: date === '2026-06-01' ? '2026-06-02T00:00:00.000Z' : undefined,
      },
    ]);

    await new HealthAutoSyncService(nativeHealthService, 'android').syncConnectedHealthApps();

    expect(importHealthReadings).toHaveBeenCalledWith(
      '2026-06-02',
      [expect.objectContaining({ date: '2026-06-02', value: 1200 })],
      { force: false }
    );
    expect(importHealthReadings).toHaveBeenCalledWith(
      '2026-06-01',
      [
        expect.objectContaining({
          date: '2026-06-01',
          value: 2450,
          endAt: '2026-06-02T00:00:00.000Z',
        }),
      ],
      { force: false }
    );

    nativeHealthService.getCaloriesBurned.mockImplementation(async (date: string) => [
      {
        type: 'total_calories',
        value: date === '2026-06-01' ? 2600 : 1300,
        date,
        source: 'Health Connect',
      },
    ]);
    await new HealthAutoSyncService(nativeHealthService, 'android').syncConnectedHealthApps({
      force: true,
    });

    expect(importHealthReadings).toHaveBeenCalledWith(
      '2026-06-01',
      [expect.objectContaining({ date: '2026-06-01', value: 2600 })],
      { force: true }
    );
  });

  it('syncs Apple Health on iOS at app open using the same deduplicating import path', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'apple_health' : null
    );
    nativeHealthService.getCaloriesBurned.mockImplementation(async (date: string) => [
      { type: 'total_calories', value: 1800, date, source: 'Apple Health' },
    ]);

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'ios'
    ).syncConnectedHealthApps({
      force: true,
    });

    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-02', {
      dataOrigin: null,
    });
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-01', {
      dataOrigin: null,
    });
    expect(result.results).toEqual([
      { provider: 'apple_health', attempted: true, imported: true, error: null },
    ]);
  });

  it('reports that Health Connect is Android-only on other native platforms', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : null
    );

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'ios'
    ).syncConnectedHealthApps({ force: true });

    expect(result.results).toEqual([
      {
        provider: 'health_connect',
        attempted: true,
        imported: false,
        error: 'Health Connect is only available on Android.',
      },
    ]);
    expect(nativeHealthService.isAvailable).not.toHaveBeenCalled();
    expect(nativeHealthService.getCaloriesBurned).not.toHaveBeenCalled();
  });

  it('reports an unavailable Health Connect device without importing', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : null
    );
    nativeHealthService.isAvailable.mockResolvedValue(false);

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ force: true });

    expect(result.results[0]).toEqual({
      provider: 'health_connect',
      attempted: true,
      imported: false,
      error: 'Health Connect is unavailable on this device.',
    });
    expect(nativeHealthService.getCaloriesBurned).not.toHaveBeenCalled();
  });

  it('reports Health Connect read failures without importing', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : null
    );
    nativeHealthService.getCaloriesBurned.mockRejectedValue(new Error('Permission was revoked.'));

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ force: true });

    expect(result.results).toEqual([
      {
        provider: 'health_connect',
        attempted: true,
        imported: false,
        error: 'Permission was revoked.',
      },
    ]);
    expect(useBurnStore.getState().importHealthReadings).not.toHaveBeenCalled();
  });

  it('performs a full manual resync after an in-flight automatic sync', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : null
    );
    let resolveReadings!: (
      value: Awaited<ReturnType<typeof nativeHealthService.getCaloriesBurned>>
    ) => void;
    nativeHealthService.getCaloriesBurned.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveReadings = resolve;
      })
    );

    const automatic = new HealthAutoSyncService(nativeHealthService, 'android');
    const manual = new HealthAutoSyncService(nativeHealthService, 'android');
    const automaticResult = automatic.syncConnectedHealthApps();
    await Promise.resolve();
    await Promise.resolve();
    const manualResult = manual.syncConnectedHealthApps({ force: true });

    resolveReadings([
      { type: 'total_calories', value: 220, date: '2026-06-02', source: 'Health Connect' },
    ]);
    await automaticResult;
    await manualResult;
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(
      HEALTH_SYNC_LOOKBACK_DAYS * 2
    );
  });

  it.each([
    ['android', 'health_connect'],
    ['ios', 'apple_health'],
  ] as const)(
    'skips stored complete days on routine %s syncs and fully resyncs manually',
    async (platform, provider) => {
      const storage = new Map<string, string>([['active-health-sync-provider', provider]]);
      (SecureStore.getItemAsync as jest.Mock).mockImplementation(
        async (key: string) => storage.get(key) ?? null
      );
      (SecureStore.setItemAsync as jest.Mock).mockImplementation(
        async (key: string, value: string) => {
          storage.set(key, value);
        }
      );
      const entries = new Map<
        string,
        { id: string; date: string; sourceType: string; caloriesBurned: number }
      >();
      const importHealthReadings = jest.fn((date: string, readings: Array<{ type: string }>) => {
        if (!readings.length) {
          entries.delete(date);
          return null;
        }
        const entry = {
          id: `health-test-${date}`,
          date,
          sourceType: `synced_${readings[0].type}`,
          caloriesBurned: -220,
        };
        entries.set(date, entry);
        return entry;
      });
      const getEntriesByDateRange = jest.fn(() => Array.from(entries.values()));
      (useBurnStore.getState as jest.Mock).mockReturnValue({
        importHealthReadings,
        getEntriesByDateRange,
      });
      const service = new HealthAutoSyncService(nativeHealthService, platform);
      await service.syncConnectedHealthApps();
      expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(30);
      expect(getEntriesByDateRange).toHaveBeenCalledWith('2026-05-04', '2026-06-02');

      nativeHealthService.getCaloriesBurned.mockClear();
      importHealthReadings.mockClear();
      const onProgress = jest.fn();
      await new HealthAutoSyncService(nativeHealthService, platform).syncConnectedHealthApps({
        minimumIntervalMs: 0,
        onProgress,
      });
      expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(1);
      expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-02', {
        dataOrigin: null,
      });
      expect(importHealthReadings).toHaveBeenCalledTimes(1);
      expect(onProgress).toHaveBeenLastCalledWith(1, 1);

      // A removed entry and an active-only fallback are both incomplete.
      entries.delete('2026-06-01');
      entries.get('2026-05-31')!.sourceType = 'synced_active_calories';
      nativeHealthService.getCaloriesBurned.mockClear();
      await service.syncConnectedHealthApps({ minimumIntervalMs: 0 });
      expect(nativeHealthService.getCaloriesBurned.mock.calls.map(([date]) => date)).toEqual([
        '2026-06-02',
        '2026-06-01',
        '2026-05-31',
      ]);

      nativeHealthService.getCaloriesBurned.mockClear();
      await service.syncConnectedHealthApps({ force: true });
      expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(30);

      // A day imported while current must be finalized after midnight.
      jest.setSystemTime(new Date('2026-06-03T12:00:00.000Z'));
      nativeHealthService.getCaloriesBurned.mockClear();
      await service.syncConnectedHealthApps({ minimumIntervalMs: 0 });
      expect(nativeHealthService.getCaloriesBurned.mock.calls.map(([date]) => date)).toEqual([
        '2026-06-03',
        '2026-06-02',
      ]);

      mockPreferences.preferredHealthSource = 'another-source';
      nativeHealthService.getCaloriesBurned.mockClear();
      await service.syncConnectedHealthApps({ minimumIntervalMs: 0 });
      expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(30);
    }
  );

  it('retries empty, active-only and failed days while retaining successful completion', async () => {
    const storage = new Map<string, string>([['active-health-sync-provider', 'health_connect']]);
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(
      async (key: string) => storage.get(key) ?? null
    );
    (SecureStore.setItemAsync as jest.Mock).mockImplementation(
      async (key: string, value: string) => {
        storage.set(key, value);
      }
    );
    const entries: Array<{ id: string; date: string; sourceType: string; caloriesBurned: number }> =
      [];
    (useBurnStore.getState as jest.Mock).mockReturnValue({
      getEntriesByDateRange: () => entries,
      importHealthReadings: (date: string, readings: Array<{ type: string }>) => {
        if (!readings.length) return null;
        const entry = {
          id: `health-test-${date}`,
          date,
          sourceType: `synced_${readings[0].type}`,
          caloriesBurned: -220,
        };
        entries.push(entry);
        return entry;
      },
    });
    nativeHealthService.getCaloriesBurned.mockImplementation(async (date: string) => {
      if (date === '2026-05-29') throw new Error('read failed');
      if (date === '2026-05-31') return [];
      return [
        {
          date,
          type: date === '2026-05-30' ? 'active_calories' : 'total_calories',
          value: -220,
          source: 'Health Connect',
        },
      ];
    });
    const service = new HealthAutoSyncService(nativeHealthService, 'android');
    await service.syncConnectedHealthApps();
    nativeHealthService.getCaloriesBurned.mockClear();
    await service.syncConnectedHealthApps({ minimumIntervalMs: 0 });
    expect(nativeHealthService.getCaloriesBurned.mock.calls.map(([date]) => date)).toEqual([
      '2026-06-02',
      '2026-05-31',
      '2026-05-30',
      '2026-05-29',
    ]);
  });

  it.each(['revoked permissions', 'partial permissions', 'granted permissions with no data'])(
    'preserves Apple snapshots and retries after an empty read with %s',
    async () => {
      const storage = new Map<string, string>([['active-health-sync-provider', 'apple_health']]);
      (SecureStore.getItemAsync as jest.Mock).mockImplementation(
        async (key: string) => storage.get(key) ?? null
      );
      (SecureStore.setItemAsync as jest.Mock).mockImplementation(
        async (key: string, value: string) => {
          storage.set(key, value);
        }
      );
      const snapshot = {
        id: 'health-apple-health-2026-06-02',
        date: '2026-06-02',
        sourceType: 'synced_total_calories' as const,
        caloriesBurned: -400,
      };
      const snapshots = new Map([[snapshot.date, snapshot]]);
      const importReadings = jest.fn((date: string, readings: Array<{ value: number }>) => {
        snapshots.delete(date);
        if (!readings.length) return null;
        const updated = { ...snapshot, date, caloriesBurned: readings[0].value };
        snapshots.set(date, updated);
        return updated;
      });
      (useBurnStore.getState as jest.Mock).mockReturnValue({
        getEntriesByDateRange: () => Array.from(snapshots.values()),
        importHealthReadings: importReadings,
      });
      // All three OS states look identical to the Apple adapter: no permission
      // query is available and HealthKit returns no usable calorie readings.
      const { hasPermissions: _hasPermissions, ...appleService } = nativeHealthService;
      nativeHealthService.getCaloriesBurned.mockResolvedValue([]);
      const service = new HealthAutoSyncService(appleService, 'ios');
      const onProgress = jest.fn();
      const result = await service.syncConnectedHealthApps({ onProgress });
      expect(result.results[0]).toMatchObject({
        imported: false,
        error: HEALTH_EMPTY_READ_MESSAGE,
      });
      expect(importReadings).not.toHaveBeenCalled();
      expect(snapshots.get(snapshot.date)).toBe(snapshot);
      expect(JSON.parse(storage.get('health-auto-sync-status')!).completion.dates).toEqual([]);
      expect(onProgress).toHaveBeenLastCalledWith(30, 30);
      expect(mockNotify).toHaveBeenCalledWith(
        expect.objectContaining({ message: HEALTH_EMPTY_READ_MESSAGE })
      );
      const entry = {
        ...snapshot,
        sourceName: 'Apple Health',
        name: 'Health',
        durationMinutes: 0,
        createdAt: '2026-06-02',
      };
      await expect(service.syncDay(entry)).rejects.toThrow(HEALTH_EMPTY_READ_MESSAGE);
      await service.syncConnectedHealthApps({ force: true });
      expect(snapshots.get(snapshot.date)).toBe(snapshot);
      expect(importReadings).not.toHaveBeenCalled();

      // Re-granting before the next foreground must refresh without waiting for
      // the scheduled interval, even with a previously preserved snapshot.
      nativeHealthService.getCaloriesBurned.mockImplementation(async (date: string) => [
        { date, type: 'total_calories', value: -500, source: 'Apple Health' },
      ]);
      await service.syncConnectedHealthApps({ minimumIntervalMs: 0 });
      expect(snapshots.get(snapshot.date)?.caloriesBurned).toBe(-500);
      expect(JSON.parse(storage.get('health-auto-sync-status')!).completion.dates).toHaveLength(29);
    }
  );

  it.each([
    [{ date: '2026-06-02', type: 'total_calories', value: 0 }],
    [{ date: '2026-06-02', type: 'active_calories', value: NaN }],
    [{ date: '2026-06-02', type: 'steps', value: 500 }],
    [{ date: '2026-01-01', type: 'total_calories', value: -500 }],
  ])('preserves snapshots for unusable automatic readings (%j)', async (reading) => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'apple_health' : null
    );
    nativeHealthService.getCaloriesBurned.mockResolvedValue([reading]);
    await new HealthAutoSyncService(nativeHealthService, 'ios').syncConnectedHealthApps();
    expect(useBurnStore.getState().importHealthReadings).not.toHaveBeenCalled();
  });

  it('keeps importing usable Apple days after an empty day and reports the retry message', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'apple_health' : null
    );
    nativeHealthService.getCaloriesBurned.mockImplementation(async (date: string) =>
      date === '2026-06-02'
        ? []
        : [{ date, type: 'total_calories', value: -500, source: 'Apple Health' }]
    );
    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'ios'
    ).syncConnectedHealthApps();
    expect(useBurnStore.getState().importHealthReadings).toHaveBeenCalledTimes(29);
    expect(useBurnStore.getState().importHealthReadings).not.toHaveBeenCalledWith(
      '2026-06-02',
      expect.anything(),
      expect.anything()
    );
    expect(result.results[0]).toMatchObject({ imported: true, error: HEALTH_EMPTY_READ_MESSAGE });
    expect(mockNotify).toHaveBeenCalledTimes(1);
  });

  it('triggers on cold start and foreground while keeping the schedule interval', () => {
    const appStateListeners: Array<(state: string) => void> = [];
    (AppState.addEventListener as jest.Mock).mockImplementation(
      (_event: string, listener: (state: string) => void) => {
        appStateListeners.push(listener);
        return { remove: jest.fn() };
      }
    );
    const sync = jest
      .spyOn(HealthAutoSyncService.prototype, 'syncConnectedHealthApps')
      .mockResolvedValue({ skipped: false, results: [] });

    const stop = startHealthAutoSync();
    expect(sync).not.toHaveBeenCalled();
    jest.advanceTimersByTime(0);
    expect(sync).toHaveBeenNthCalledWith(1, {
      minimumIntervalMs: 0,
    });

    appStateListeners[0]('background');
    appStateListeners[0]('active');
    expect(sync).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(0);
    expect(sync).toHaveBeenNthCalledWith(2, {
      minimumIntervalMs: 0,
    });

    jest.advanceTimersByTime(HEALTH_AUTO_SYNC_INTERVAL_MS);
    expect(sync).toHaveBeenNthCalledWith(3);
    stop();
  });

  it('forces Health Connect re-projection when the calorie target changes', () => {
    const sync = jest
      .spyOn(HealthAutoSyncService.prototype, 'syncConnectedHealthApps')
      .mockResolvedValue({ skipped: false, results: [] });

    const stop = startHealthAutoSync();
    sync.mockClear();
    useTargetsStore.setState((state) => ({ targetRevision: state.targetRevision + 1 }));

    expect(sync).toHaveBeenCalledTimes(1);
    expect(sync).toHaveBeenCalledWith({ force: true });
    stop();
  });

  it('cancels deferred opens on background and cleanup, and ignores duplicate active events', () => {
    let listener: (state: string) => void = () => undefined;
    const remove = jest.fn();
    (AppState.addEventListener as jest.Mock).mockImplementation((_event, callback) => {
      listener = callback;
      return { remove };
    });
    const sync = jest
      .spyOn(HealthAutoSyncService.prototype, 'syncConnectedHealthApps')
      .mockResolvedValue({ skipped: false, results: [] });
    const stop = startHealthAutoSync();
    listener('background');
    jest.advanceTimersByTime(0);
    expect(sync).not.toHaveBeenCalled();
    listener('active');
    listener('active');
    jest.advanceTimersByTime(0);
    expect(sync).toHaveBeenCalledTimes(1);
    listener('background');
    listener('active');
    stop();
    jest.advanceTimersByTime(HEALTH_AUTO_SYNC_INTERVAL_MS);
    expect(sync).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('waits for foreground when launched in the background', () => {
    AppState.currentState = 'background';
    const sync = jest
      .spyOn(HealthAutoSyncService.prototype, 'syncConnectedHealthApps')
      .mockResolvedValue({ skipped: false, results: [] });
    const stop = startHealthAutoSync();
    jest.advanceTimersByTime(0);
    expect(sync).not.toHaveBeenCalled();
    stop();
  });
});

describe('per-day health refresh', () => {
  const entry = {
    id: 'health-health-connect-2026-06-01',
    date: '2026-06-01',
    name: 'Health Connect active calories',
    caloriesBurned: -100,
    durationMinutes: 0,
    createdAt: '2026-06-01T12:00:00Z',
    sourceType: 'synced_active_calories' as const,
    sourceName: 'Health Connect',
  };
  const importHealthReadings = jest.fn();
  const service = new HealthAutoSyncService(nativeHealthService, 'android');
  beforeEach(() => {
    jest.clearAllMocks();
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : 'complete'
    );
    nativeHealthService.isAvailable.mockResolvedValue(true);
    nativeHealthService.getCaloriesBurned.mockResolvedValue([
      { date: entry.date, type: 'active_calories', value: -200, source: 'Health Connect' },
    ]);
    (useBurnStore.getState as jest.Mock).mockReturnValue({ importHealthReadings });
  });
  it('reads and imports exactly the requested day without updating global sync bookkeeping', async () => {
    mockPreferences.preferredHealthSource = 'com.fitbit';
    await service.syncDay(entry);
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(1);
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith(entry.date, {
      dataOrigin: 'com.fitbit',
    });
    expect(importHealthReadings).toHaveBeenCalledWith(entry.date, expect.any(Array), {
      force: true,
    });
    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  });
  it.each([
    { readings: [] },
    { readings: [{ date: '2026-05-31', type: 'active_calories', value: -300 }] },
  ])('preserves the snapshot when usable readings are missing (%j)', async ({ readings }) => {
    nativeHealthService.getCaloriesBurned.mockResolvedValue(readings);
    await expect(service.syncDay(entry)).rejects.toThrow('No calorie data');
    expect(importHealthReadings).not.toHaveBeenCalled();
  });
  it('preserves the snapshot after a provider error', async () => {
    nativeHealthService.getCaloriesBurned.mockRejectedValue(new Error('Read failed'));
    await expect(service.syncDay(entry)).rejects.toThrow('Read failed');
    expect(importHealthReadings).not.toHaveBeenCalled();
  });
  it('hides manual, disconnected and other-platform imports', async () => {
    await expect(service.canSyncDay({ ...entry, sourceType: 'manual' })).resolves.toBe(false);
    await expect(service.canSyncDay({ ...entry, sourceName: 'Apple Health' })).resolves.toBe(false);
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    await expect(service.canSyncDay(entry)).resolves.toBe(false);
    await expect(service.syncDay(entry)).rejects.toThrow('disconnected');
    expect(nativeHealthService.getCaloriesBurned).not.toHaveBeenCalled();
  });
  it('refreshes an authorized Apple Health snapshot on iOS', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'apple_health' : 'complete'
    );
    const appleEntry = { ...entry, sourceName: 'Apple Health' };
    await new HealthAutoSyncService(nativeHealthService, 'ios').syncDay(appleEntry);
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(1);
    expect(importHealthReadings).toHaveBeenCalledWith(entry.date, expect.any(Array), {
      force: true,
    });
  });

  it('checks existing permission grants without requesting access', async () => {
    const hasPermissions = jest.fn().mockResolvedValue(false);
    const guardedService = new HealthAutoSyncService(
      { ...nativeHealthService, hasPermissions },
      'android'
    );
    await expect(guardedService.canSyncDay(entry)).resolves.toBe(false);
    expect(nativeHealthService.requestPermissions).not.toHaveBeenCalled();
  });
});
