jest.mock('react-native', () => ({
  AppState: {
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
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
import { AppState } from 'react-native';
import { useBurnStore } from '@/stores/burnStore';
import { useTargetsStore } from '@/stores/targetsStore';
import {
  HEALTH_APP_OPEN_DEBOUNCE_MS,
  HEALTH_AUTO_SYNC_INTERVAL_MS,
  HEALTH_SYNC_LOOKBACK_DAYS,
  INITIAL_HEALTH_SYNC_LOOKBACK_DAYS,
  HealthAutoSyncService,
  startHealthAutoSync,
} from '../HealthAutoSyncService';

const nativeHealthService = {
  isAvailable: jest.fn(),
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
    nativeHealthService.getCaloriesBurned.mockImplementation(async (date: string) => [
      { type: 'total_calories', value: 220, date, source: 'Health Connect' },
    ]);
    (useBurnStore.getState as jest.Mock).mockReturnValue({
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

  it('uses a shorter debounce for an app-open sync', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === 'health-auto-sync-status') {
        return JSON.stringify({ lastAttemptedAt: '2026-06-02T11:55:00.000Z' });
      }
      return 'health_connect';
    });

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ minimumIntervalMs: HEALTH_APP_OPEN_DEBOUNCE_MS });

    expect(result.skipped).toBe(false);
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(HEALTH_SYNC_LOOKBACK_DAYS);
  });

  it('debounces app-open syncs within two minutes', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === 'health-auto-sync-status') {
        return JSON.stringify({ lastAttemptedAt: '2026-06-02T11:59:00.001Z' });
      }
      return 'health_connect';
    });

    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ minimumIntervalMs: HEALTH_APP_OPEN_DEBOUNCE_MS });

    expect(result).toEqual({ skipped: true, results: [] });
    expect(nativeHealthService.getCaloriesBurned).not.toHaveBeenCalled();
  });

  it('returns safely without native credential storage on web', async () => {
    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'web'
    ).syncConnectedHealthApps({ force: true });

    expect(result).toEqual({ skipped: false, results: [] });
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
  });

  it('does not sync until Health Connect is connected', async () => {
    const result = await new HealthAutoSyncService(
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ force: true });

    expect(result).toEqual({ skipped: false, results: [] });
    expect(nativeHealthService.getCaloriesBurned).not.toHaveBeenCalled();
  });

  it('uses a seven-day window for the first sync after install', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) =>
      key === 'active-health-sync-provider' ? 'health_connect' : null
    );
    const onProgress = jest.fn();

    await new HealthAutoSyncService(nativeHealthService, 'android').syncConnectedHealthApps({
      force: true,
      onProgress,
    });

    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(
      INITIAL_HEALTH_SYNC_LOOKBACK_DAYS
    );
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenNthCalledWith(1, '2026-06-02', {
      dataOrigin: null,
    });
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenLastCalledWith('2026-05-27', {
      dataOrigin: null,
    });
    expect(onProgress).toHaveBeenNthCalledWith(1, 0, INITIAL_HEALTH_SYNC_LOOKBACK_DAYS);
    expect(onProgress).toHaveBeenLastCalledWith(
      INITIAL_HEALTH_SYNC_LOOKBACK_DAYS,
      INITIAL_HEALTH_SYNC_LOOKBACK_DAYS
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
        INITIAL_HEALTH_SYNC_LOOKBACK_DAYS * 2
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
    (useBurnStore.getState as jest.Mock).mockReturnValue({ importHealthReadings });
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
    expect(useBurnStore.getState).not.toHaveBeenCalled();
  });

  it('shares an in-flight sync across automatic and manual service instances', async () => {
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
    await expect(manualResult).resolves.toEqual(await automaticResult);
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledTimes(
      INITIAL_HEALTH_SYNC_LOOKBACK_DAYS
    );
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
    expect(sync).toHaveBeenNthCalledWith(1, {
      minimumIntervalMs: HEALTH_APP_OPEN_DEBOUNCE_MS,
    });

    appStateListeners[0]('active');
    expect(sync).toHaveBeenNthCalledWith(2, {
      minimumIntervalMs: HEALTH_APP_OPEN_DEBOUNCE_MS,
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
});
