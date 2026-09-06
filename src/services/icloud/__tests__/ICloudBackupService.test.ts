import type { SQLiteDatabase } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { CURRENT_SCHEMA_VERSION } from '@/db/schema';
import { ExportService, type ExportData } from '@/services/export/ExportService';
import { ImportService } from '@/services/import/ImportService';
import { refreshStoresAfterRestore } from '@/stores/refreshAfterRestore';
import { fingerprintICloudExport, ICloudBackupService } from '../ICloudBackupService';
import type { ICloudBackupNativeModule } from '../ICloudBackupNative';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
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
const now = new Date('2026-09-06T12:00:00.000Z');

function backup(overrides: Partial<ExportData> = {}): ExportData {
  return {
    exportedAt: now.toISOString(),
    version: 7,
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

function envelope(data: ExportData): string {
  return JSON.stringify({
    syncVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: data.exportedAt,
    sourceDevice: { model: 'Remote iPhone', anonymousId: 'remote-device' },
    fingerprint: fingerprintICloudExport(data),
    data,
  });
}

describe('ICloudBackupService', () => {
  let secureValues: Map<string, string>;
  let local: ExportData;
  let importData: jest.Mock;
  let nativeModule: jest.Mocked<ICloudBackupNativeModule>;

  beforeEach(() => {
    jest.clearAllMocks();
    secureValues = new Map();
    (SecureStore.getItemAsync as jest.Mock).mockImplementation((key: string) =>
      Promise.resolve(secureValues.get(key) ?? null)
    );
    (SecureStore.setItemAsync as jest.Mock).mockImplementation((key: string, value: string) => {
      secureValues.set(key, value);
      return Promise.resolve();
    });
    local = backup();
    (ExportService as jest.Mock).mockImplementation(() => ({
      exportData: jest.fn(() => local),
    }));
    importData = jest.fn();
    (ImportService as jest.Mock).mockImplementation(() => ({
      parse: jest.fn((json: string) => JSON.parse(json)),
      importData,
    }));
    nativeModule = {
      getAccountStatus: jest.fn().mockResolvedValue('available'),
      readBackup: jest.fn().mockResolvedValue(null),
      writeBackup: jest.fn().mockResolvedValue(undefined),
      deleteBackup: jest.fn().mockResolvedValue(undefined),
    };
  });

  function service() {
    return new ICloudBackupService(mockDb, {
      nativeModule,
      containerIdentifier: 'iCloud.com.example.calorietracker',
      clock: () => now,
      deviceModel: () => 'Local iPhone',
      generateDeviceId: () => 'local-device',
    });
  }

  it('creates an iCloud backup with the complete portable export', async () => {
    local = backup({ diaryEntries: [{ id: 'entry-1' } as never] });

    const status = await service().syncNow();

    expect(status.state).toBe('synced');
    const written = JSON.parse(nativeModule.writeBackup.mock.calls[0][1]);
    expect(written.data).toEqual(local);
    expect(written.syncVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(written.sourceDevice).toEqual({
      model: 'Local iPhone',
      anonymousId: 'local-device',
    });
  });

  it('restores iCloud into a fresh install on the same account', async () => {
    const remote = backup({ diaryEntries: [{ id: 'remote-entry' } as never] });
    nativeModule.readBackup.mockResolvedValue(envelope(remote));

    const status = await service().syncNow();

    expect(status.authoritativeSide).toBe('remote');
    expect(importData).toHaveBeenCalledWith(remote, 'overwrite');
    expect(refreshStoresAfterRestore).toHaveBeenCalled();
    expect(nativeModule.writeBackup).not.toHaveBeenCalled();
  });

  it('requires an explicit choice when local and iCloud both changed', async () => {
    local = backup({ diaryEntries: [{ id: 'local-entry' } as never] });
    const remote = backup({ diaryEntries: [{ id: 'remote-entry' } as never] });
    nativeModule.readBackup.mockResolvedValue(envelope(remote));
    secureValues.set(
      'icloud-backup-status',
      JSON.stringify({
        state: 'synced',
        accountStatus: 'available',
        lastSyncedFingerprint: 'prior-fingerprint',
      })
    );

    const status = await service().syncNow();

    expect(status.state).toBe('conflict');
    expect(status.conflict?.differences.length).toBeGreaterThan(0);
    expect(importData).not.toHaveBeenCalled();
    expect(nativeModule.writeBackup).not.toHaveBeenCalled();
  });

  it('falls back safely when the iCloud account is signed out', async () => {
    nativeModule.getAccountStatus.mockResolvedValue('signed_out');

    const status = await service().syncNow();

    expect(status).toMatchObject({
      state: 'unavailable',
      accountStatus: 'signed_out',
    });
    expect(status.lastError).toContain('Sign in to iCloud');
    expect(nativeModule.readBackup).not.toHaveBeenCalled();
    expect(nativeModule.writeBackup).not.toHaveBeenCalled();
  });

  it('contains native entitlement lookup failures', async () => {
    nativeModule.getAccountStatus.mockRejectedValue(new Error('missing entitlement'));

    const status = await service().syncNow();

    expect(status).toMatchObject({ state: 'unavailable', accountStatus: 'unavailable' });
    expect(status.lastError).toContain('Use JSON backup instead');
    expect(nativeModule.readBackup).not.toHaveBeenCalled();
    expect(nativeModule.writeBackup).not.toHaveBeenCalled();
  });
});
