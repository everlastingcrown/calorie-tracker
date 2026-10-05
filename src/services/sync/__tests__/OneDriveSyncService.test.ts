import { useInAppNotificationStore } from '@/stores/inAppNotificationStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { ExportService } from '@/services/export/ExportService';
import { ImportService } from '@/services/import/ImportService';
import { refreshStoresAfterRestore } from '@/stores/refreshAfterRestore';
import { OneDriveSyncService } from '../OneDriveSyncService';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));
jest.mock('@/services/export/ExportService', () => ({ ExportService: jest.fn() }));
jest.mock('@/services/import/ImportService', () => ({ ImportService: jest.fn() }));
jest.mock('@/stores/refreshAfterRestore', () => ({ refreshStoresAfterRestore: jest.fn() }));

const mockDb = {} as SQLiteDatabase;

function response(overrides: Partial<Response> = {}): Response {
  return {
    ok: true,
    status: 200,
    json: jest.fn().mockResolvedValue({}),
    text: jest.fn().mockResolvedValue(''),
    ...overrides,
  } as unknown as Response;
}

describe('OneDriveSyncService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    usePreferencesStore.setState({
      preferences: {
        ...usePreferencesStore.getState().preferences,
        inAppNotificationsEnabled: true,
      },
    });
    useInAppNotificationStore.setState({ notifications: [], seenEvents: new Set() });
    global.fetch = jest.fn();
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    (ExportService as jest.Mock).mockImplementation(() => ({
      exportAsJson: jest.fn().mockReturnValue('{"version":3}'),
    }));
    (ImportService as jest.Mock).mockImplementation(() => ({
      parse: jest.fn().mockReturnValue({ version: 8 }),
      importData: jest.fn(),
    }));
  });

  it('creates a backup in the OneDrive app folder when none exists', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response({ ok: false, status: 404 }))
      .mockResolvedValueOnce(response());

    const status = await new OneDriveSyncService(mockDb).syncNow('token-1');

    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('/me/drive/special/approot:/calorie-tracker-backup.json'),
      expect.objectContaining({ headers: { Authorization: 'Bearer token-1' } })
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/me/drive/special/approot:/calorie-tracker-backup.json:/content'),
      expect.objectContaining({
        method: 'PUT',
        body: '{"version":3}',
      })
    );
    expect(status.state).toBe('synced');
    expect(useInAppNotificationStore.getState().notifications[0].title).toBe('Backup synced');
    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      'onedrive-sync-status',
      expect.stringContaining('"state":"synced"')
    );
  });

  it('merges an existing OneDrive backup before uploading the combined export', async () => {
    const importData = jest.fn();
    (ImportService as jest.Mock).mockImplementation(() => ({
      parse: jest.fn().mockReturnValue({ version: 8 }),
      importData,
    }));
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ id: 'file-1' }) }))
      .mockResolvedValueOnce(response({ text: jest.fn().mockResolvedValue('{"version":3}') }))
      .mockResolvedValueOnce(response());

    const status = await new OneDriveSyncService(mockDb).syncNow('token-1');

    expect(importData).toHaveBeenCalledWith({ version: 8 }, 'merge', undefined);
    expect(refreshStoresAfterRestore).toHaveBeenCalledTimes(1);
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(status.state).toBe('synced');
  });

  it.each(['abort', 'skip', 'use_installed'] as const)(
    'reviews food differences before a OneDrive upload: %s',
    async (policy) => {
      const error = Object.assign(new Error('Food review required'), {
        name: 'MissingFoodSourcesError',
        missingSources: [],
      });
      const importData = jest.fn().mockImplementationOnce(() => {
        throw error;
      });
      (ImportService as jest.Mock).mockImplementation(() => ({
        parse: jest.fn().mockReturnValue({ version: 9 }),
        importData,
      }));
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ id: 'file-1' }) }))
        .mockResolvedValueOnce(response({ text: jest.fn().mockResolvedValue('{"version":9}') }))
        .mockResolvedValueOnce(response());
      const review = jest.fn().mockResolvedValue(policy);
      const status = await new OneDriveSyncService(mockDb, review).syncNow('token-1');
      expect(status.state).toBe(policy === 'abort' ? 'error' : 'synced');
      expect(importData).toHaveBeenCalledTimes(policy === 'abort' ? 1 : 2);
      expect(global.fetch).toHaveBeenCalledTimes(policy === 'abort' ? 2 : 3);
      if (policy !== 'abort')
        expect(importData).toHaveBeenLastCalledWith({ version: 9 }, 'merge', policy);
    }
  );

  it('preserves the last successful sync time when a OneDrive request fails', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ state: 'synced', lastSyncedAt: '2026-07-20T10:00:00.000Z' })
    );
    (global.fetch as jest.Mock).mockResolvedValueOnce(response({ ok: false, status: 401 }));

    const status = await new OneDriveSyncService(mockDb).syncNow('expired-token');

    expect(useInAppNotificationStore.getState().notifications[0].title).toBe(
      'Backup sync needs attention'
    );
    expect(status).toEqual({
      state: 'error',
      lastSyncedAt: '2026-07-20T10:00:00.000Z',
      lastError: 'OneDrive backup lookup failed (401)',
    });
  });
});
