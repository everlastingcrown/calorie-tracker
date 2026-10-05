jest.mock('react-native', () => ({
  AppState: {
    addEventListener: jest.fn(() => ({ remove: jest.fn() })),
  },
  Platform: { OS: 'android' },
}));

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
}));

jest.mock('@/db/database', () => ({
  getDatabase: jest.fn(),
}));

jest.mock('@/services/auth/GoogleNativeAuthService', () => ({
  getExistingGoogleNativeAccessToken: jest.fn(),
}));

jest.mock('@/components/settings/settingsAuth', () => ({
  getGoogleOAuthConfig: jest.fn(() => ({})),
}));

jest.mock('../GoogleDriveSyncService', () => ({
  GoogleDriveSyncService: jest.fn(),
}));

import * as SecureStore from 'expo-secure-store';
import { AppState } from 'react-native';
import { getGoogleOAuthConfig } from '@/components/settings/settingsAuth';
import { getExistingGoogleNativeAccessToken } from '@/services/auth/GoogleNativeAuthService';
import type { GoogleDriveSyncStatus } from '../GoogleDriveSyncService';
import {
  GOOGLE_DRIVE_AUTO_SYNC_INTERVAL_MS,
  GoogleDriveAutoSyncService,
  startGoogleDriveAutoSync,
} from '../GoogleDriveAutoSyncService';

const now = new Date('2026-09-05T12:00:00.000Z');
const syncedStatus: GoogleDriveSyncStatus = {
  state: 'synced',
  lastSyncedAt: now.toISOString(),
  lastError: null,
};

describe('GoogleDriveAutoSyncService', () => {
  const getAccessToken = jest.fn();
  const syncNow = jest.fn();
  const refreshAccessToken = jest.fn();

  beforeEach(() => {
    jest.resetAllMocks();
    (getGoogleOAuthConfig as jest.Mock).mockReturnValue({});
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    (SecureStore.setItemAsync as jest.Mock).mockResolvedValue(undefined);
    getAccessToken.mockResolvedValue('drive-token');
    syncNow.mockResolvedValue(syncedStatus);
    refreshAccessToken.mockResolvedValue('refreshed-token');
  });

  function service() {
    return new GoogleDriveAutoSyncService({
      clock: () => now,
      createSyncService: () => ({ getAccessToken, syncNow }),
      refreshAccessToken,
    });
  }

  it('syncs immediately on the first app open when Drive is set up', async () => {
    await expect(service().syncOnAppOpen()).resolves.toEqual({
      skipped: false,
      status: syncedStatus,
    });

    expect(getAccessToken).toHaveBeenCalledWith(refreshAccessToken);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'google-drive-auto-sync-status',
      JSON.stringify({ lastAttemptedAt: now.toISOString() })
    );
    expect(syncNow).toHaveBeenCalledWith('drive-token');
  });

  it.each([2, 7, 30])('refreshes the previous token on day %i without user input', async (day) => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ lastAttemptedAt: '2026-09-01T12:00:00.000Z' })
    );
    (getExistingGoogleNativeAccessToken as jest.Mock).mockResolvedValue({
      accessToken: `day-${day}-token`,
    });
    getAccessToken.mockImplementation(async (refresh) => refresh('previous-day-token'));
    const autoSync = new GoogleDriveAutoSyncService({
      clock: () => new Date(Date.UTC(2026, 8, day, 12)),
      createSyncService: () => ({ getAccessToken, syncNow }),
    });

    await expect(autoSync.syncOnAppOpen()).resolves.toMatchObject({ skipped: false });
    expect(getExistingGoogleNativeAccessToken).toHaveBeenCalledWith(
      {},
      expect.any(Array),
      expect.any(String),
      'previous-day-token'
    );
    expect(syncNow).toHaveBeenCalledWith(`day-${day}-token`);
  });

  it('does not sync again inside the one-hour minimum interval', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ lastAttemptedAt: '2026-09-05T11:00:00.001Z' })
    );

    await expect(service().syncOnAppOpen()).resolves.toEqual({ skipped: true, status: null });

    expect(getAccessToken).not.toHaveBeenCalled();
    expect(syncNow).not.toHaveBeenCalled();
  });

  it('syncs once the configurable minimum interval has elapsed', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ lastAttemptedAt: '2026-09-05T11:00:00.000Z' })
    );

    await expect(
      service().syncOnAppOpen(GOOGLE_DRIVE_AUTO_SYNC_INTERVAL_MS)
    ).resolves.toMatchObject({ skipped: false, status: syncedStatus });
    expect(syncNow).toHaveBeenCalledTimes(1);
  });

  it('does not consume the interval when Drive has not been set up', async () => {
    getAccessToken.mockResolvedValue(null);

    await expect(service().syncOnAppOpen()).resolves.toEqual({ skipped: true, status: null });

    expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
    expect(syncNow).not.toHaveBeenCalled();
  });

  it('returns the existing error status without rejecting app startup', async () => {
    const errorStatus: GoogleDriveSyncStatus = {
      state: 'error',
      lastSyncedAt: null,
      lastError: 'Couldn’t reach Google Drive.',
    };
    syncNow.mockResolvedValue(errorStatus);

    await expect(service().syncOnAppOpen()).resolves.toEqual({
      skipped: false,
      status: errorStatus,
    });
  });

  it('triggers on cold start and each foreground transition', () => {
    const appStateListeners: Array<(state: string) => void> = [];
    (AppState.addEventListener as jest.Mock).mockImplementation(
      (_event: string, listener: (state: string) => void) => {
        appStateListeners.push(listener);
        return { remove: jest.fn() };
      }
    );
    const sync = jest
      .spyOn(GoogleDriveAutoSyncService.prototype, 'syncOnAppOpen')
      .mockResolvedValue({ skipped: true, status: null });

    const stop = startGoogleDriveAutoSync();
    expect(sync).toHaveBeenCalledTimes(1);

    appStateListeners[0]('background');
    expect(sync).toHaveBeenCalledTimes(1);
    appStateListeners[0]('active');
    expect(sync).toHaveBeenCalledTimes(2);
    stop();
  });
});
