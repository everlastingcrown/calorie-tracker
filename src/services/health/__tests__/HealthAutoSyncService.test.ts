jest.mock('react-native', () => ({
  AppState: {
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  Platform: { OS: 'android' },
}));

jest.mock('expo-constants', () => ({
  expoConfig: {
    extra: {
      googleOAuth: { webClientId: 'google-web-client' },
      garminOAuth: { clientId: 'garmin-client' },
    },
  },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('@/services/auth/GoogleNativeAuthService', () => ({
  getExistingGoogleNativeAccessToken: jest.fn(),
}));

jest.mock('@/stores/burnStore', () => ({
  useBurnStore: {
    getState: jest.fn(),
  },
}));

jest.mock('../index', () => ({
  healthService: {
    getCaloriesBurned: jest.fn(),
  },
}));

import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { getExistingGoogleNativeAccessToken } from '@/services/auth/GoogleNativeAuthService';
import { useBurnStore } from '@/stores/burnStore';
import { HealthAutoSyncService } from '../HealthAutoSyncService';

const googleFitService = {
  getCaloriesBurned: jest.fn(),
};

const garminService = {
  getStatus: jest.fn(),
  getStoredToken: jest.fn(),
  getCaloriesBurned: jest.fn(),
  getActivityBurnEntries: jest.fn(),
  markSynced: jest.fn(),
  markError: jest.fn(),
};

const nativeHealthService = {
  isAvailable: jest.fn(),
  requestPermissions: jest.fn(),
  getCaloriesBurned: jest.fn(),
};

describe('HealthAutoSyncService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-06-02T12:00:00.000Z'));
    Platform.OS = 'android';
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    (getExistingGoogleNativeAccessToken as jest.Mock).mockResolvedValue(null);
    (useBurnStore.getState as jest.Mock).mockReturnValue({
      importHealthReadings: jest.fn(() => ({ id: 'health-google-fit-2026-06-02' })),
      importHealthBurnEntries: jest.fn(() => []),
    });
    googleFitService.getCaloriesBurned.mockResolvedValue([
      { type: 'total_calories', value: 100, date: '2026-06-02', source: 'Google Fit' },
    ]);
    garminService.getStatus.mockResolvedValue({
      connected: false,
      lastSyncedAt: null,
      lastError: null,
    });
    garminService.getStoredToken.mockResolvedValue(null);
    garminService.getCaloriesBurned.mockResolvedValue([
      { type: 'total_calories', value: 200, date: '2026-06-02', source: 'Garmin' },
    ]);
    garminService.getActivityBurnEntries.mockResolvedValue([]);
    garminService.markSynced.mockResolvedValue({
      connected: true,
      lastSyncedAt: '2026-06-02T12:00:00.000Z',
      lastError: null,
    });
    garminService.markError.mockResolvedValue({
      connected: true,
      lastSyncedAt: null,
      lastError: 'failed',
    });
    nativeHealthService.getCaloriesBurned.mockResolvedValue([
      { type: 'total_calories', value: 220, date: '2026-06-02', source: 'Garmin Health Connect' },
    ]);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('skips background syncs until the 10 minute interval has elapsed', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ lastAttemptedAt: '2026-06-02T11:55:01.000Z' })
    );

    const result = await new HealthAutoSyncService(
      googleFitService as never,
      garminService as never,
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps();

    expect(result).toEqual({ skipped: true, results: [] });
    expect(getExistingGoogleNativeAccessToken).not.toHaveBeenCalled();
  });

  it('returns safely without native credential storage on web', async () => {
    const result = await new HealthAutoSyncService(
      googleFitService as never,
      garminService as never,
      nativeHealthService,
      'web'
    ).syncConnectedHealthApps({ force: true });

    expect(result).toEqual({ skipped: false, results: [] });
    expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
    expect(garminService.getStatus).not.toHaveBeenCalled();
  });

  it('imports Google Fit calories with an existing native token', async () => {
    (getExistingGoogleNativeAccessToken as jest.Mock).mockResolvedValue({
      accessToken: 'fit-token',
    });
    const importHealthReadings = jest.fn(() => ({ id: 'health-google-fit-2026-06-02' }));
    (useBurnStore.getState as jest.Mock).mockReturnValue({ importHealthReadings });

    const result = await new HealthAutoSyncService(
      googleFitService as never,
      garminService as never,
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps();

    expect(googleFitService.getCaloriesBurned).toHaveBeenCalledWith('fit-token', '2026-06-02');
    expect(importHealthReadings).toHaveBeenCalledWith(
      '2026-06-02',
      [{ type: 'total_calories', value: 100, date: '2026-06-02', source: 'Google Fit' }],
      { force: false }
    );
    expect(result.results[0]).toMatchObject({ provider: 'google_fit', attempted: true });
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'health-auto-sync-status',
      JSON.stringify({ lastAttemptedAt: '2026-06-02T12:00:00.000Z' })
    );
  });

  it('only syncs the active Google Fit provider when Garmin is also connected', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === 'active-health-sync-provider') return 'google_fit';
      return null;
    });
    (getExistingGoogleNativeAccessToken as jest.Mock).mockResolvedValue({
      accessToken: 'fit-token',
    });
    garminService.getStatus.mockResolvedValue({
      connected: true,
      lastSyncedAt: '2026-06-02T11:00:00.000Z',
      lastError: null,
    });

    const result = await new HealthAutoSyncService(
      googleFitService as never,
      garminService as never,
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps();

    expect(googleFitService.getCaloriesBurned).toHaveBeenCalledWith('fit-token', '2026-06-02');
    expect(nativeHealthService.getCaloriesBurned).not.toHaveBeenCalled();
    expect(result.results).toHaveLength(1);
    expect(result.results[0]).toMatchObject({ provider: 'google_fit', attempted: true });
  });

  it('only syncs the active Garmin provider when Google Fit has a token', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === 'active-health-sync-provider') return 'garmin';
      return null;
    });
    (getExistingGoogleNativeAccessToken as jest.Mock).mockResolvedValue({
      accessToken: 'fit-token',
    });
    garminService.getStatus.mockResolvedValue({
      connected: true,
      lastSyncedAt: '2026-06-02T11:00:00.000Z',
      lastError: null,
    });

    const result = await new HealthAutoSyncService(
      googleFitService as never,
      garminService as never,
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps();

    expect(googleFitService.getCaloriesBurned).not.toHaveBeenCalled();
    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-02', {
      preferredSource: 'garmin',
    });
    expect(result.results).toHaveLength(1);
    expect(result.results[0]).toMatchObject({ provider: 'garmin', attempted: true });
  });

  it('syncs calories from non-Garmin Health Connect providers', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (key: string) => {
      if (key === 'active-health-sync-provider') return 'health_connect';
      return null;
    });
    nativeHealthService.isAvailable.mockResolvedValue(true);
    nativeHealthService.getCaloriesBurned.mockResolvedValue([
      {
        type: 'total_calories',
        value: 2100,
        date: '2026-06-02',
        source: 'Health Connect',
      },
    ]);
    const importHealthReadings = jest.fn(() => ({
      id: 'health-health-connect-2026-06-02',
    }));
    (useBurnStore.getState as jest.Mock).mockReturnValue({
      importHealthReadings,
      importHealthBurnEntries: jest.fn(() => []),
    });

    const result = await new HealthAutoSyncService(
      googleFitService as never,
      garminService as never,
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps({ force: true });

    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-02');
    expect(importHealthReadings).toHaveBeenCalledWith(
      '2026-06-02',
      [
        {
          type: 'total_calories',
          value: 2100,
          date: '2026-06-02',
          source: 'Health Connect',
        },
      ],
      { force: true }
    );
    expect(result.results).toEqual([
      { provider: 'health_connect', attempted: true, imported: true, error: null },
    ]);
    expect(garminService.markSynced).not.toHaveBeenCalled();
  });

  it('syncs connected Android Garmin data through Health Connect', async () => {
    garminService.getStatus.mockResolvedValue({
      connected: true,
      lastSyncedAt: '2026-06-02T11:00:00.000Z',
      lastError: null,
    });

    await new HealthAutoSyncService(
      googleFitService as never,
      garminService as never,
      nativeHealthService,
      'android'
    ).syncConnectedHealthApps();

    expect(nativeHealthService.getCaloriesBurned).toHaveBeenCalledWith('2026-06-02', {
      preferredSource: 'garmin',
    });
    expect(garminService.markSynced).toHaveBeenCalled();
  });

  it('uses stored Garmin OAuth tokens off Android', async () => {
    Platform.OS = 'ios';
    garminService.getStoredToken.mockResolvedValue({ accessToken: 'garmin-token' });

    await new HealthAutoSyncService(
      googleFitService as never,
      garminService as never,
      nativeHealthService,
      'ios'
    ).syncConnectedHealthApps();

    expect(garminService.getCaloriesBurned).toHaveBeenCalledWith('garmin-token', '2026-06-02');
    expect(garminService.getActivityBurnEntries).toHaveBeenCalledWith('garmin-token', '2026-06-02');
    expect(garminService.markSynced).toHaveBeenCalled();
  });

  it('imports individual Garmin activities alongside the daily total', async () => {
    Platform.OS = 'ios';
    garminService.getStoredToken.mockResolvedValue({ accessToken: 'garmin-token' });
    const activity = {
      id: 'garmin-activity-run-1',
      name: 'Morning run',
      date: '2026-06-02',
      durationMinutes: 30,
      caloriesBurned: 320,
      createdAt: '2026-06-02T07:00:00.000Z',
      sourceType: 'synced_active_calories',
      sourceName: 'Garmin',
    };
    garminService.getActivityBurnEntries.mockResolvedValue([activity]);
    const importHealthBurnEntries = jest.fn(() => [activity]);
    (useBurnStore.getState as jest.Mock).mockReturnValue({
      importHealthReadings: jest.fn(() => ({ id: 'health-garmin-2026-06-02' })),
      importHealthBurnEntries,
    });

    const result = await new HealthAutoSyncService(
      googleFitService as never,
      garminService as never,
      nativeHealthService,
      'ios'
    ).syncConnectedHealthApps();

    expect(importHealthBurnEntries).toHaveBeenCalledWith([activity], { force: false });
    expect(result.results[0]).toMatchObject({ imported: true });
  });
});
