import { useInAppNotificationStore } from '@/stores/inAppNotificationStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { ExportService, type ExportData } from '@/services/export/ExportService';
import { CURRENT_SCHEMA_VERSION } from '@/db/schema';
import { ImportService } from '@/services/import/ImportService';
import { refreshStoresAfterRestore } from '@/stores/refreshAfterRestore';
import { GoogleDriveSyncService } from '../GoogleDriveSyncService';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

jest.mock('@/services/export/ExportService', () => ({
  ...jest.requireActual('@/services/export/ExportService'),
  ExportService: jest.fn(),
}));

jest.mock('@/services/import/ImportService', () => ({
  ImportService: jest.fn(),
}));

jest.mock('@/stores/refreshAfterRestore', () => ({
  refreshStoresAfterRestore: jest.fn(),
}));

const mockDb = {} as SQLiteDatabase;
const now = new Date('2026-08-03T12:00:00.000Z');

function backup(overrides: Partial<ExportData> = {}): ExportData {
  return {
    exportedAt: '2026-08-03T10:00:00.000Z',
    version: 9,
    foods: [],
    foodReferences: [],
    diaryEntries: [],
    burnEntries: [],
    deletedHealthBurnEntries: [],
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
    syncVersion: CURRENT_SCHEMA_VERSION,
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
  let appState: string;
  let appStateListener: ((state: string) => void) | null;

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
      exportData: jest.fn(() => local),
      exportAsJson: jest.fn(() => JSON.stringify(local)),
    }));
    importData = jest.fn();
    appState = 'active';
    appStateListener = null;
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
      currentAppState: () => appState,
      subscribeToAppState: (listener) => {
        appStateListener = listener;
        return { remove: jest.fn() };
      },
    });
  }

  it('clears the token and sync history when disconnected', async () => {
    secureValues.set(
      'google-drive-sync-token',
      JSON.stringify({ accessToken: 'old-account-token', expiresAt: null })
    );
    secureValues.set(
      'google-drive-sync-status',
      JSON.stringify({
        state: 'synced',
        lastSyncedAt: '2026-08-02T10:00:00.000Z',
        lastSyncedFingerprint: 'old-account-fingerprint',
        authoritativeSide: 'remote',
      })
    );

    const syncService = service();
    await syncService.signOut();

    await expect(syncService.getStoredToken()).resolves.toBeNull();
    await expect(syncService.getStatus()).resolves.toMatchObject({
      state: 'signed_out',
      lastSyncedAt: null,
      lastError: null,
      lastSyncedFingerprint: null,
      authoritativeSide: null,
    });
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('google-drive-sync-token');
    expect(secureValues.get('google-drive-sync-status')).not.toContain('old-account-fingerprint');
  });

  it('retains the local clear audit when disconnected', async () => {
    secureValues.set(
      'google-drive-sync-status',
      JSON.stringify({
        state: 'pending',
        lastClearedAt: '2026-08-02T11:00:00.000Z',
        clearAuditLog: [{ attemptedAt: '2026-08-02T11:00:00.000Z', outcome: 'success' }],
      })
    );

    const syncService = service();
    await syncService.signOut();

    await expect(syncService.getStatus()).resolves.toMatchObject({
      state: 'signed_out',
      lastClearedAt: '2026-08-02T11:00:00.000Z',
      clearAuditLog: [{ attemptedAt: '2026-08-02T11:00:00.000Z', outcome: 'success' }],
    });
  });

  it('refreshes a cached native token without clearing the sync lineage', async () => {
    secureValues.set(
      'google-drive-sync-token',
      JSON.stringify({ accessToken: 'expired-access-token', expiresAt: null })
    );
    secureValues.set(
      'google-drive-sync-status',
      JSON.stringify({
        state: 'synced',
        lastSyncedAt: '2026-08-02T10:00:00.000Z',
        lastSyncedFingerprint: 'baseline-fingerprint',
      })
    );

    const syncService = service();
    await expect(syncService.getAccessToken(async () => 'refreshed-access-token')).resolves.toBe(
      'refreshed-access-token'
    );

    await expect(syncService.getStoredToken()).resolves.toMatchObject({
      accessToken: 'refreshed-access-token',
      expiresAt: null,
    });
    await expect(syncService.getStatus()).resolves.toMatchObject({
      state: 'synced',
      lastSyncedAt: '2026-08-02T10:00:00.000Z',
      lastSyncedFingerprint: 'baseline-fingerprint',
    });
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });

  it.each(['no saved credential', 'silent restore error'])(
    'keeps Drive as the auth authority after %s',
    async (reason) => {
      secureValues.set(
        'google-drive-sync-token',
        JSON.stringify({ accessToken: 'cached-token', expiresAt: null })
      );
      const refresh = jest.fn(async () => {
        if (reason === 'silent restore error') throw new Error('Network unavailable');
        return null;
      });
      const syncService = service();
      const token = await syncService.getAccessToken(refresh);
      expect(refresh).toHaveBeenCalledWith('cached-token');
      expect(token).toBe('cached-token');

      (global.fetch as jest.Mock).mockResolvedValueOnce(
        response({ ok: false, status: 401, text: jest.fn().mockResolvedValue('Unauthorized') })
      );
      await expect(syncService.syncNow(token!)).resolves.toMatchObject({
        state: 'error',
        failureCode: 'authentication',
        retryable: false,
      });
    }
  );

  it('reconnects after a revoked token without creating a recovery conflict', async () => {
    const remote = backup();
    const baselineFingerprint = fingerprint(remote);
    local = backup({ diaryEntries: [{ id: 'local-after-missed-sync' } as never] });
    secureValues.set(
      'google-drive-sync-token',
      JSON.stringify({ accessToken: 'revoked-access-token', expiresAt: null })
    );
    secureValues.set(
      'google-drive-sync-status',
      JSON.stringify({
        state: 'synced',
        lastSyncedAt: '2026-08-02T10:00:00.000Z',
        lastSyncedFingerprint: baselineFingerprint,
      })
    );
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      response({
        ok: false,
        status: 401,
        text: jest.fn().mockResolvedValue('{"error":"invalid credentials"}'),
      })
    );

    const syncService = service();
    await expect(syncService.syncNow('revoked-access-token')).resolves.toMatchObject({
      state: 'error',
      failureCode: 'authentication',
      lastSyncedFingerprint: baselineFingerprint,
    });

    await syncService.saveToken({ accessToken: 'reauthorized-access-token', expiresAt: null });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(
        response({ text: jest.fn().mockResolvedValue(envelope(remote, baselineFingerprint)) })
      )
      .mockResolvedValueOnce(response());

    await expect(syncService.syncNow('reauthorized-access-token')).resolves.toMatchObject({
      state: 'synced',
      authoritativeSide: 'local',
      conflict: null,
    });

    expect(importData).not.toHaveBeenCalled();
    expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
  });
  it('creates a Drive backup with source-device metadata', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ files: [] }) }))
      .mockResolvedValueOnce(response());

    const status = await service().syncNow('token-1');

    expect(status).toMatchObject({
      state: 'synced',
      authoritativeSide: 'local',
      remoteBackupExists: true,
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

  it('removes the Drive backup without changing local data or the connection', async () => {
    secureValues.set(
      'google-drive-sync-token',
      JSON.stringify({ accessToken: 'token-1', expiresAt: null })
    );
    secureValues.set(
      'google-drive-sync-status',
      JSON.stringify({ state: 'synced', lastSyncedAt: '2026-08-02T10:00:00.000Z' })
    );
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({
          json: jest.fn().mockResolvedValue({ files: [{ id: 'backup-file' }] }),
        })
      )
      .mockResolvedValueOnce(response({ status: 204 }));

    const syncService = service();
    const status = await syncService.clearRemoteData('token-1');

    expect(global.fetch).toHaveBeenNthCalledWith(
      2,
      'https://www.googleapis.com/drive/v3/files/backup-file',
      expect.objectContaining({ method: 'DELETE' })
    );
    expect(importData).not.toHaveBeenCalled();
    expect(ExportService).not.toHaveBeenCalled();
    await expect(syncService.getStoredToken()).resolves.toMatchObject({ accessToken: 'token-1' });
    expect(status).toMatchObject({
      state: 'pending',
      lastSyncedAt: null,
      remoteBackupExists: false,
      lastClearedAt: now.toISOString(),
      lastClearError: null,
      clearAuditLog: [{ attemptedAt: now.toISOString(), outcome: 'success' }],
    });
  });

  it('treats an already-missing Drive backup as a successful removal', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      response({ json: jest.fn().mockResolvedValue({ files: [] }) })
    );

    const status = await service().clearRemoteData('token-1');

    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect(status.lastClearedAt).toBe(now.toISOString());
    expect(status.remoteBackupExists).toBe(false);
  });

  it('refreshes whether removable backup data exists on Drive', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'backup-file' }] }) })
      )
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ files: [] }) }));

    const syncService = service();
    await expect(syncService.refreshRemoteBackupPresence('token-1')).resolves.toMatchObject({
      remoteBackupExists: true,
    });
    await expect(syncService.refreshRemoteBackupPresence('token-1')).resolves.toMatchObject({
      remoteBackupExists: false,
    });
  });

  it('records a failed removal without changing the sync state or connection', async () => {
    secureValues.set(
      'google-drive-sync-token',
      JSON.stringify({ accessToken: 'token-1', expiresAt: null })
    );
    secureValues.set(
      'google-drive-sync-status',
      JSON.stringify({
        state: 'synced',
        lastSyncedAt: '2026-08-02T10:00:00.000Z',
        lastSyncedFingerprint: 'existing-fingerprint',
      })
    );
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({
          json: jest.fn().mockResolvedValue({ files: [{ id: 'backup-file' }] }),
        })
      )
      .mockResolvedValueOnce(
        response({
          ok: false,
          status: 503,
          text: jest.fn().mockResolvedValue('temporarily unavailable'),
        })
      );

    const syncService = service();
    await expect(syncService.clearRemoteData('token-1')).rejects.toThrow(
      /temporarily unavailable.*local data.*connection were not changed/i
    );

    await expect(syncService.getStoredToken()).resolves.toMatchObject({ accessToken: 'token-1' });
    await expect(syncService.getStatus()).resolves.toMatchObject({
      state: 'synced',
      lastSyncedAt: '2026-08-02T10:00:00.000Z',
      lastSyncedFingerprint: 'existing-fingerprint',
      lastClearAttemptedAt: now.toISOString(),
      clearAuditLog: [
        expect.objectContaining({ attemptedAt: now.toISOString(), outcome: 'failure' }),
      ],
    });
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
    expect(importData).toHaveBeenCalledWith(remote, 'overwrite', 'abort');
    expect(refreshStoresAfterRestore).toHaveBeenCalledTimes(1);
    expect(status).toMatchObject({
      state: 'synced',
      authoritativeSide: 'remote',
      lastDevice: { model: 'Pixel 9', anonymousId: 'remote-device' },
    });
  });

  it.each([
    ['automatic', 'addition'],
    ['automatic', 'edit'],
    ['automatic', 'deletion'],
    ['automatic', 'first-device addition'],
    ['manual', 'addition'],
    ['manual', 'edit'],
    ['manual', 'deletion'],
    ['manual', 'first-device addition'],
  ])('protects a diary %s restore from a delayed-download %s', async (mode, mutation) => {
    local = backup({
      diaryEntries:
        mutation === 'first-device addition'
          ? []
          : [{ id: 'entry-original', calories: 100 } as never],
    });
    if (mutation !== 'first-device addition') {
      secureValues.set(
        'google-drive-sync-status',
        JSON.stringify({ state: 'synced', lastSyncedFingerprint: fingerprint(local) })
      );
    }
    const remote = backup({ diaryEntries: [{ id: 'entry-remote' } as never] });
    let finishDownload!: (body: string) => void;
    let downloadStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      downloadStarted = resolve;
    });
    const download = new Promise<string>((resolve) => {
      finishDownload = resolve;
    });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(
        response({
          text: jest.fn(() => {
            downloadStarted();
            return download;
          }),
        })
      );

    const syncService = service();
    const pending =
      mode === 'automatic'
        ? syncService.syncNow('token-1')
        : syncService.resolveConflict('token-1', 'keep_remote');
    await started;
    local = backup({
      diaryEntries:
        mutation === 'deletion'
          ? []
          : mutation === 'edit'
            ? [{ id: 'entry-original', calories: 250 } as never]
            : [...local.diaryEntries, { id: 'entry-recent', calories: 300 } as never],
    });
    const current = local;
    finishDownload(envelope(remote, fingerprint(remote)));
    const status = await pending;

    expect(status.state).toBe('conflict');
    expect(status.lastSyncedFingerprint).not.toBe(fingerprint(remote));
    expect(status.lastResolution).toBeFalsy();
    expect(status.conflict?.differences.map((item) => item.label)).toContain('Diary entries');
    expect(importData).not.toHaveBeenCalled();
    expect(refreshStoresAfterRestore).not.toHaveBeenCalled();
    expect(local).toEqual(current);
    expect(useInAppNotificationStore.getState().notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          message: 'Review the Google Drive backup conflict in Settings.',
        }),
      ])
    );

    // The existing Settings recovery path keeps the newly logged meal on both sides.
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(response());
    const resolved = await service().resolveConflict('token-1', 'keep_local');
    expect(resolved).toMatchObject({ state: 'synced', authoritativeSide: 'local' });
    expect((global.fetch as jest.Mock).mock.calls[3][1].body).toContain(
      `"diaryEntries":${JSON.stringify(current.diaryEntries)}`
    );
    expect(importData).not.toHaveBeenCalled();
  });

  it.each(['sync', 'keep_local'] as const)(
    'queues manual %s behind an automatic download across service instances',
    async (operation) => {
      local = backup({ diaryEntries: [{ id: 'original' } as never] });
      secureValues.set(
        'google-drive-sync-status',
        JSON.stringify({
          state: 'synced',
          lastSyncedFingerprint: fingerprint(local),
        })
      );
      const remote = backup({ diaryEntries: [{ id: 'remote' } as never] });
      let finishDownload!: (body: string) => void;
      let downloadStarted!: () => void;
      const started = new Promise<void>((resolve) => {
        downloadStarted = resolve;
      });
      const download = new Promise<string>((resolve) => {
        finishDownload = resolve;
      });
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce(
          response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
        )
        .mockResolvedValueOnce(
          response({
            text: jest.fn(() => {
              downloadStarted();
              return download;
            }),
          })
        )
        .mockResolvedValueOnce(
          response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
        )
        .mockResolvedValueOnce(
          operation === 'sync'
            ? response({ text: jest.fn().mockResolvedValue(envelope(remote, fingerprint(remote))) })
            : response()
        );
      const automatic = service().syncNow('token-1');
      await started;
      local = backup({ diaryEntries: [...local.diaryEntries, { id: 'recent' } as never] });
      const manual =
        operation === 'sync'
          ? service().syncNow('token-1')
          : service().resolveConflict('token-1', 'keep_local');
      await Promise.resolve();
      expect(global.fetch).toHaveBeenCalledTimes(2);
      finishDownload(envelope(remote, fingerprint(remote)));
      expect((await automatic).state).toBe('conflict');
      expect((await manual).state).toBe(operation === 'sync' ? 'conflict' : 'synced');
      if (operation === 'keep_local') {
        expect((await service().getStatus()).authoritativeSide).toBe('local');
        expect((global.fetch as jest.Mock).mock.calls[3][1].body).toContain(
          `"diaryEntries":${JSON.stringify(local.diaryEntries)}`
        );
      } else {
        expect((await service().getStatus()).state).toBe('conflict');
        expect(local.diaryEntries).toContainEqual({ id: 'recent' });
      }
      expect(importData).not.toHaveBeenCalled();
    }
  );

  it.each(['automatic', 'manual'])(
    'rechecks local data after food review for %s restore',
    async (mode) => {
      const remote = backup({ diaryEntries: [{ id: 'remote' } as never] });
      importData.mockImplementationOnce(() => {
        throw Object.assign(new Error('Review required'), {
          name: 'MissingFoodSourcesError',
          missingSources: [],
        });
      });
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce(
          response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
        )
        .mockResolvedValueOnce(
          response({ text: jest.fn().mockResolvedValue(envelope(remote, fingerprint(remote))) })
        );
      const reviewFoodReferences = jest.fn(async () => {
        local = backup({ diaryEntries: [{ id: 'recent' } as never] });
        return 'skip' as const;
      });
      const syncService = new GoogleDriveSyncService(mockDb, { reviewFoodReferences });
      const status =
        mode === 'automatic'
          ? await syncService.syncNow('token-1')
          : await syncService.resolveConflict('token-1', 'keep_remote');
      expect(status.state).toBe('conflict');
      expect(importData).toHaveBeenCalledTimes(1); // Read-only validation failed before review.
      expect(refreshStoresAfterRestore).not.toHaveBeenCalled();
      expect(local.diaryEntries).toContainEqual({ id: 'recent' });
    }
  );

  it('round-trips app A Drive data through a fresh app B to equivalent state', async () => {
    local = backup({
      targets: [{ id: 'new-setup-target' } as never],
      appPreferences: { theme: 'system' },
    });
    const remote = backup({
      exportedAt: '2026-08-03T11:00:00.000Z',
      foods: [{ id: 'food-remote', source: 'user' } as never],
      diaryEntries: [{ id: 'entry-remote', foodId: 'food-remote' } as never],
      burnEntries: [{ id: 'burn-remote' } as never],
      targets: [{ id: 'restored-target' } as never],
      mealCombos: [{ id: 'combo-remote' } as never],
      mealComboItems: [{ id: 'combo-item-remote' } as never],
      appPreferences: {
        theme: 'dark',
        units: 'kcal',
        mealReminderEnabled: 'true',
        mealReminderTime: '07:45',
        datasetUpdateStrategy: 'manual',
        preferredHealthSource: 'com.garmin.android.apps.connectmobile',
        favoriteFoodIds: JSON.stringify(['missing-branded-food', 'food-remote']),
        hiddenRecentFoodIds: JSON.stringify(['missing-seed-food']),
      },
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

    expect(importData).toHaveBeenCalledWith(remote, 'overwrite', 'abort');
    expect(importData.mock.calls[0][0].appPreferences).toMatchObject({
      mealReminderEnabled: 'true',
      mealReminderTime: '07:45',
      datasetUpdateStrategy: 'manual',
      preferredHealthSource: 'com.garmin.android.apps.connectmobile',
      favoriteFoodIds: JSON.stringify(['missing-branded-food', 'food-remote']),
      hiddenRecentFoodIds: JSON.stringify(['missing-seed-food']),
    });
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
    expect(refreshStoresAfterRestore).toHaveBeenCalledTimes(1);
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

  it('keeps the conflict safeguard when local content is only a health deletion', async () => {
    local = backup({
      deletedHealthBurnEntries: [
        { id: 'health-connect-deleted', deletedAt: '2026-08-03T09:00:00.000Z' },
      ],
    });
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
    expect(status.conflict?.differences.map((item) => item.label)).toContain(
      'Deleted health entries'
    );
    expect(importData).not.toHaveBeenCalled();
  });

  it('rejects a deprecated unwrapped cloud backup and requires a clean slate', async () => {
    const legacy = { ...local } as Partial<ExportData>;
    delete legacy.appPreferences;
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(
        response({ text: jest.fn().mockResolvedValue(JSON.stringify(legacy)) })
      );

    const status = await service().syncNow('token-1');

    expect(status.state).toBe('error');
    expect(status.failureCode).toBe('invalid_backup');
    expect(status.lastError).toMatch(/deprecated.*start fresh/i);
    expect(global.fetch).toHaveBeenCalledTimes(2);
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

    expect(importData).toHaveBeenCalledWith(remote, 'overwrite', 'abort');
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
      lastError: 'Google Drive is temporarily unavailable. Try again in a moment.',
      failureCode: 'server',
      retryable: true,
      lastFailedAt: now.toISOString(),
      lastOutcome: 'rolled_back',
    });
  });

  it('classifies a network timeout and retries successfully without re-authentication', async () => {
    (global.fetch as jest.Mock).mockRejectedValueOnce(new TypeError('Network request timed out'));
    const syncService = service();

    await expect(syncService.syncNow('same-token')).resolves.toMatchObject({
      state: 'error',
      failureCode: 'network',
      retryable: true,
      lastError: 'Couldn’t reach Google Drive. Check your connection and try again.',
    });

    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ files: [] }) }))
      .mockResolvedValueOnce(response());
    await expect(syncService.syncNow('same-token')).resolves.toMatchObject({
      state: 'synced',
      lastOutcome: 'success',
    });
  });

  it('asks the user to reconnect when Drive authorization is revoked', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      response({
        ok: false,
        status: 401,
        text: jest.fn().mockResolvedValue('{"error":"invalid credentials"}'),
      })
    );

    await expect(service().syncNow('revoked-token')).resolves.toMatchObject({
      state: 'error',
      failureCode: 'authentication',
      retryable: false,
      lastError: 'Google Drive access expired. Reconnect Google Drive to continue.',
    });
  });

  it('reports quota exhaustion without exposing the Drive response', async () => {
    (global.fetch as jest.Mock).mockResolvedValueOnce(
      response({
        ok: false,
        status: 403,
        text: jest.fn().mockResolvedValue('{"reason":"storageQuotaExceeded"}'),
      })
    );

    await expect(service().syncNow('token-1')).resolves.toMatchObject({
      state: 'error',
      failureCode: 'quota',
      retryable: true,
      lastError:
        'Google Drive storage or request quota was reached. Free space or wait, then try again.',
    });
  });

  it('rejects a malformed remote payload before changing local data', async () => {
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(response({ text: jest.fn().mockResolvedValue('{not-json') }));

    await expect(service().syncNow('token-1')).resolves.toMatchObject({
      state: 'error',
      failureCode: 'invalid_backup',
      retryable: false,
      lastOutcome: 'rolled_back',
    });
    expect(useInAppNotificationStore.getState().notifications[0].title).toBe(
      'Backup sync needs attention'
    );
    expect(importData).not.toHaveBeenCalled();
  });

  it('stops safely when the app backgrounds during sync', async () => {
    (global.fetch as jest.Mock).mockImplementationOnce(async () => {
      appState = 'background';
      appStateListener?.('background');
      return response({ json: jest.fn().mockResolvedValue({ files: [] }) });
    });

    await expect(service().syncNow('token-1')).resolves.toMatchObject({
      state: 'error',
      failureCode: 'interrupted',
      retryable: true,
      lastOutcome: 'rolled_back',
    });
    expect(importData).not.toHaveBeenCalled();
  });

  it('contains a forced exception from the local restore path', async () => {
    const remote = backup({ diaryEntries: [{ id: 'remote-entry' } as never] });
    importData.mockImplementationOnce(() => {
      throw new Error('forced crash injection');
    });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(
        response({ text: jest.fn().mockResolvedValue(envelope(remote, fingerprint(remote))) })
      );

    await expect(service().syncNow('token-1')).resolves.toMatchObject({
      state: 'error',
      failureCode: 'unknown',
      lastOutcome: 'rolled_back',
    });
  });

  it('returns missing food sources without changing local data', async () => {
    const remote = backup({ diaryEntries: [{ id: 'remote-entry' } as never] });
    importData.mockImplementationOnce(() => {
      const error = new Error('missing source') as Error & { missingSources: unknown[] };
      error.name = 'MissingFoodSourcesError';
      error.missingSources = [
        {
          databaseId: 'food-seed:seed-2026-08',
          databaseName: 'Bundled offline food database (seed-2026-08)',
          sourceType: 'bundled_seed',
          countryCode: null,
          missingFoodIds: ['usda-123'],
        },
      ];
      throw error;
    });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(
        response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
      )
      .mockResolvedValueOnce(
        response({ text: jest.fn().mockResolvedValue(envelope(remote, fingerprint(remote))) })
      );

    await expect(service().syncNow('token-1')).resolves.toMatchObject({
      state: 'error',
      failureCode: 'missing_food_sources',
      retryable: false,
      lastOutcome: 'rolled_back',
      missingFoodSources: [
        expect.objectContaining({
          databaseId: 'food-seed:seed-2026-08',
          sourceType: 'bundled_seed',
        }),
      ],
    });
  });
  it.each(['abort', 'skip', 'use_installed'] as const)(
    'reviews food differences before a Drive restore: %s',
    async (policy) => {
      const remote = backup({ diaryEntries: [{ id: 'remote-entry' } as never] });
      const sources = [
        {
          databaseId: 'seed',
          databaseName: 'Offline foods',
          sourceType: 'bundled_seed',
          countryCode: null,
          missingFoodIds: ['apple'],
        },
      ];
      const error = Object.assign(new Error('Food review required'), {
        name: 'MissingFoodSourcesError',
        missingSources: sources,
      });
      importData.mockImplementationOnce(() => {
        throw error;
      });
      (global.fetch as jest.Mock)
        .mockResolvedValueOnce(
          response({ json: jest.fn().mockResolvedValue({ files: [{ id: 'drive-file-1' }] }) })
        )
        .mockResolvedValueOnce(
          response({ text: jest.fn().mockResolvedValue(envelope(remote, fingerprint(remote))) })
        );
      const reviewFoodReferences = jest.fn().mockResolvedValue(policy);
      const status = await new GoogleDriveSyncService(mockDb, { reviewFoodReferences }).syncNow(
        'token-1'
      );
      expect(reviewFoodReferences).toHaveBeenCalledWith(sources);
      expect(status.state).toBe(policy === 'abort' ? 'error' : 'synced');
      expect(importData).toHaveBeenCalledTimes(policy === 'abort' ? 1 : 2);
      if (policy !== 'abort')
        expect(importData).toHaveBeenLastCalledWith(remote, 'overwrite', policy);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    }
  );

  it('still uploads a backup when in-app notifications are disabled', async () => {
    usePreferencesStore.setState({
      preferences: {
        ...usePreferencesStore.getState().preferences,
        inAppNotificationsEnabled: false,
      },
    });
    (global.fetch as jest.Mock)
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ files: [] }) }))
      .mockResolvedValueOnce(response({ json: jest.fn().mockResolvedValue({ id: 'new-backup' }) }));
    const status = await service().syncNow('token-1');
    expect(status.state).toBe('synced');
    expect(global.fetch).toHaveBeenCalledTimes(2);
    expect(useInAppNotificationStore.getState().notifications).toEqual([]);
  });
});
