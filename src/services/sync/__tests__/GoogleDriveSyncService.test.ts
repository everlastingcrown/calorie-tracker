import type { SQLiteDatabase } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { ExportService, type ExportData } from '@/services/export/ExportService';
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
const now = new Date('2026-08-03T12:00:00.000Z');

function backup(overrides: Partial<ExportData> = {}): ExportData {
  return {
    exportedAt: '2026-08-03T10:00:00.000Z',
    version: 3,
    foods: [],
    diaryEntries: [],
    burnEntries: [],
    targets: [],
    userProfile: null,
    mealCombos: [],
    mealComboItems: [],
    appPreferences: { theme: 'dark' },
    ...overrides,
  };
}

function envelope(data: ExportData, fingerprint: string, model = 'Pixel 9'): string {
  return JSON.stringify({
    syncVersion: 1,
    exportedAt: data.exportedAt,
    sourceDevice: { model, anonymousId: 'remote-device' },
    fingerprint,
    data,
  });
}

function fingerprint(data: ExportData): string {
  const { exportedAt: _exportedAt, ...content } = data;
  const input = JSON.stringify(content);
  let first = 0x811c9dc5;
  let second = 0x9e3779b9;
  for (let index = 0; index < input.length; index++) {
    const code = input.charCodeAt(index);
    first = Math.imul(first ^ code, 0x01000193);
    second = Math.imul(second ^ code, 0x85ebca6b);
  }
  return `${(first >>> 0).toString(16).padStart(8, '0')}${(second >>> 0)
    .toString(16)
    .padStart(8, '0')}`;
}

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
  let secureValues: Map<string, string>;
  let local: ExportData;
  let importData: jest.Mock;

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn();
    secureValues = new Map();
    (SecureStore.getItemAsync as jest.Mock).mockImplementation((key: string) =>
      Promise.resolve(secureValues.get(key) ?? null)
    );
    (SecureStore.setItemAsync as jest.Mock).mockImplementation((key: string, value: string) => {
      secureValues.set(key, value);
      return Promise.resolve();
    });
    (SecureStore.deleteItemAsync as jest.Mock).mockImplementation((key: string) => {
      secureValues.delete(key);
      return Promise.resolve();
    });
    local = backup();
    (ExportService as jest.Mock).mockImplementation(() => ({
      exportAsJson: jest.fn(() => JSON.stringify(local)),
    }));
    importData = jest.fn();
    (ImportService as jest.Mock).mockImplementation(() => ({
      parse: jest.fn((json: string) => JSON.parse(json)),
      importData,
    }));
  });

  function service() {
    return new GoogleDriveSyncService(mockDb, {
      clock: () => now,
      deviceModel: () => 'Galaxy S25',
      generateDeviceId: () => 'local-device',
    });
  }

  it('creates a Drive backup with source-device metadata', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ files: [] }) }))
      .mockResolvedValueOnce(response());

    const status = await service().syncNow('token-1');

    expect(status).toMatchObject({
      state: 'synced',
      authoritativeSide: 'local',
      lastDevice: { model: 'Galaxy S25', anonymousId: 'local-device' },
    });
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/upload/drive/v3/files?uploadType=multipart'),
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"anonymousId":"local-device"'),
      })
    );
  });

  it('pulls and overwrites local data when only Drive changed', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ files: [] }) }))
      .mockResolvedValueOnce(response());
    const baseline = await service().syncNow('token-1');
    const remote = backup({
      exportedAt: '2026-08-03T11:00:00.000Z',
      diaryEntries: [{ id: 'entry-remote' } as never],
    });
    (global.fetch as jest.Mock).mockReset();
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(
        response({ text: jest.fn().mockResolvedValue(envelope(remote, 'remote-fingerprint')) })
      );

    const status = await service().syncNow('token-1');

    expect(baseline.lastSyncedFingerprint).toBeTruthy();
    expect(importData).toHaveBeenCalledWith(remote, 'overwrite');
    expect(status).toMatchObject({
      state: 'synced',
      authoritativeSide: 'remote',
      lastDevice: { model: 'Pixel 9', anonymousId: 'remote-device' },
    });
  });

  it('restores Drive on the first sync after local app data was cleared', async () => {
    local = backup({
      targets: [{ id: 'new-setup-target' } as never],
      appPreferences: { theme: 'system' },
    });
    const remote = backup({
      exportedAt: '2026-08-03T11:00:00.000Z',
      foods: [{ id: 'food-remote', source: 'user' } as never],
      diaryEntries: [{ id: 'entry-remote', foodId: 'food-remote' } as never],
      targets: [{ id: 'restored-target' } as never],
    });
    const remoteFingerprint = fingerprint(remote);
    const remoteJson = envelope(remote, remoteFingerprint);
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(response({ text: jest.fn().mockResolvedValue(remoteJson) }));

    const syncService = service();
    const firstStatus = await syncService.syncNow('token-1');

    expect(importData).toHaveBeenCalledWith(remote, 'overwrite');
    expect(firstStatus).toMatchObject({
      state: 'synced',
      authoritativeSide: 'remote',
      lastSyncedFingerprint: remoteFingerprint,
    });

    // The restored database now exports the Drive copy. A follow-on sync must remain stable and
    // must not repeat the destructive import.
    local = remote;
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(response({ text: jest.fn().mockResolvedValue(remoteJson) }));

    const secondStatus = await syncService.syncNow('token-1');

    expect(importData).toHaveBeenCalledTimes(1);
    expect(secondStatus).toMatchObject({
      state: 'synced',
      authoritativeSide: 'in_sync',
      lastSyncedFingerprint: remoteFingerprint,
    });
  });

  it('keeps the conflict safeguard when a first-time sync has local diary data', async () => {
    local = backup({ diaryEntries: [{ id: 'entry-local' } as never] });
    const remote = backup({ diaryEntries: [{ id: 'entry-remote' } as never] });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(
        response({ text: jest.fn().mockResolvedValue(envelope(remote, 'remote-fingerprint')) })
      );

    const status = await service().syncNow('token-1');

    expect(status.state).toBe('conflict');
    expect(importData).not.toHaveBeenCalled();
  });

  it('upgrades a matching legacy backup without presenting a false conflict', async () => {
    const legacy = { ...local } as Partial<ExportData>;
    delete legacy.appPreferences;
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(
        response({ text: jest.fn().mockResolvedValue(JSON.stringify(legacy)) })
      )
      .mockResolvedValueOnce(response());

    const status = await service().syncNow('token-1');

    expect(status.state).toBe('synced');
    expect(status.authoritativeSide).toBe('local');
    expect(global.fetch).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('/upload/drive/v3/files/drive-file-1'),
      expect.objectContaining({ method: 'PATCH' })
    );
  });

  it('surfaces a diff without changing either side when both copies diverged', async () => {
    secureValues.set(
      'google-drive-sync-status',
      JSON.stringify({ state: 'synced', lastSyncedFingerprint: 'baseline' })
    );
    local = backup({ diaryEntries: [{ id: 'local-entry' } as never] });
    const remote = backup({
      exportedAt: '2026-08-03T11:00:00.000Z',
      mealCombos: [{ id: 'remote-meal' } as never],
    });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(
        response({ text: jest.fn().mockResolvedValue(envelope(remote, 'remote-changed')) })
      );

    const status = await service().syncNow('token-1');

    expect(status.state).toBe('conflict');
    expect(status.conflict).toMatchObject({
      remoteDevice: { model: 'Pixel 9', anonymousId: 'remote-device' },
    });
    expect(status.conflict?.differences.map((item) => item.label)).toEqual(
      expect.arrayContaining(['Diary entries', 'Saved meals'])
    );
    expect(importData).not.toHaveBeenCalled();
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('resolves a conflict by restoring the Drive copy and records the choice', async () => {
    const remote = backup({ diaryEntries: [{ id: 'remote-entry' } as never] });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(
        response({ text: jest.fn().mockResolvedValue(envelope(remote, 'remote-changed')) })
      );

    const status = await service().resolveConflict('token-1', 'keep_remote');

    expect(importData).toHaveBeenCalledWith(remote, 'overwrite');
    expect(status).toMatchObject({
      state: 'synced',
      authoritativeSide: 'remote',
      lastResolution: { choice: 'keep_remote', resolvedAt: now.toISOString() },
    });
  });

  it('resolves a conflict by uploading the local copy and records the choice', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(response());

    const status = await service().resolveConflict('token-1', 'keep_local');

    expect(importData).not.toHaveBeenCalled();
    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/upload/drive/v3/files/drive-file-1'),
      expect.objectContaining({ method: 'PATCH' })
    );
    expect(status).toMatchObject({
      state: 'synced',
      authoritativeSide: 'local',
      lastResolution: { choice: 'keep_local', resolvedAt: now.toISOString() },
    });
  });

  it('records an error status when Drive upload fails', async () => {
    secureValues.set(
      'google-drive-sync-status',
      JSON.stringify({ state: 'synced', lastSyncedAt: '2026-05-21T10:00:00.000Z' })
    );
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ files: [] }) }))
      .mockResolvedValueOnce(response({ ok: false, status: 500 }));

    const status = await service().syncNow('token-1');

    expect(status).toMatchObject({
      state: 'error',
      lastSyncedAt: '2026-05-21T10:00:00.000Z',
      lastError: 'Google Drive backup upload failed (500)',
    });
  });
});
