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
import { useBurnStore } from '@/stores/burnStore';
import { HealthAutoSyncService } from '../HealthAutoSyncService';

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
    nativeHealthService.getCaloriesBurned.mockResolvedValue([
      { type: 'total_calories', value: 220, date: '2026-06-02', source: 'Health Connect' },
    ]);
    (useBurnStore.getState as jest.Mock).mockReturnValue({
      importHealthReadings: jest.fn(() => ({ id: 'health-health-connect-2026-06-02' })),
    });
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

  it('restricts automatic sync to the persisted Health Connect origin', async () => {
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
    expect(result.results).toEqual([
      { provider: 'health_connect', attempted: true, imported: true, error: null },
    ]);
  });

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
  });
});
