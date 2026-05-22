import type { SQLiteDatabase } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { ExportService } from '@/services/export/ExportService';
import { ImportService } from '@/services/import/ImportService';
import { GoogleDriveSyncService } from '../GoogleDriveSyncService';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('@/services/export/ExportService', () => ({
  ExportService: jest.fn(),
}));

jest.mock('@/services/import/ImportService', () => ({
  ImportService: jest.fn(),
}));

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

describe('GoogleDriveSyncService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
    (ExportService as jest.Mock).mockImplementation(() => ({
      exportAsJson: jest.fn().mockReturnValue('{"version":2}'),
    }));
    (ImportService as jest.Mock).mockImplementation(() => ({
      parse: jest.fn().mockReturnValue({ version: 2 }),
      importData: jest.fn(),
    }));
  });

  it('creates a Google Drive appData backup when no backup exists', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ files: [] }) }))
      .mockResolvedValueOnce(response());

    const status = await new GoogleDriveSyncService(mockDb).syncNow('token-1');

    expect(global.fetch).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('spaces=appDataFolder'),
      expect.objectContaining({ headers: { Authorization: 'Bearer token-1' } })
    );
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/upload/drive/v3/files?uploadType=multipart'),
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"parents":["appDataFolder"]'),
      })
    );
    expect(status.state).toBe('synced');
    expect(SecureStore.setItemAsync).toHaveBeenLastCalledWith(
      'google-drive-sync-status',
      expect.stringContaining('"state":"synced"')
    );
  });

  it('merges an existing remote backup before replacing it with the local export', async () => {
    const importData = jest.fn();
    (ImportService as jest.Mock).mockImplementation(() => ({
      parse: jest.fn().mockReturnValue({ version: 2 }),
      importData,
    }));
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(response({ text: jest.fn().mockResolvedValue('{"version":2}') }))
      .mockResolvedValueOnce(response());

    const status = await new GoogleDriveSyncService(mockDb).syncNow('token-1');

    expect(importData).toHaveBeenCalledWith({ version: 2 }, 'merge');
    expect(global.fetch).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/upload/drive/v3/files/drive-file-1?uploadType=multipart'),
      expect.objectContaining({ method: 'PATCH' })
    );
    expect(status.state).toBe('synced');
  });

  it('records an error status when Drive upload fails', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(
      JSON.stringify({ state: 'synced', lastSyncedAt: '2026-05-21T10:00:00.000Z' })
    );
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ files: [] }) }))
      .mockResolvedValueOnce(response({ ok: false, status: 500 }));

    const status = await new GoogleDriveSyncService(mockDb).syncNow('token-1');

    expect(status).toEqual({
      state: 'error',
      lastSyncedAt: '2026-05-21T10:00:00.000Z',
      lastError: 'Google Drive backup upload failed (500)',
    });
  });
});
