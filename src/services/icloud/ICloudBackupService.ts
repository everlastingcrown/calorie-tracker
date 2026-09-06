import type { SQLiteDatabase } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { CURRENT_SCHEMA_VERSION } from '@/db/schema';
import { BackupSerializer } from '@/services/backup/BackupSerializer';
import { CURRENT_BACKUP_VERSION, type ExportData } from '@/services/export/ExportService';
import type { MissingFoodSource } from '@/services/import/ImportService';
import { buildGoogleDriveDiff, type GoogleDriveDiffItem } from '@/services/sync/GoogleDriveDiff';
import { refreshStoresAfterRestore } from '@/stores/refreshAfterRestore';
import {
  getICloudBackupNativeModule,
  getICloudContainerIdentifier,
  type ICloudAccountStatus,
  type ICloudBackupNativeModule,
} from './ICloudBackupNative';

export type ICloudBackupState =
  | 'unavailable'
  | 'ready'
  | 'pending'
  | 'synced'
  | 'conflict'
  | 'error';
export type ICloudConflictChoice = 'keep_local' | 'keep_remote';

export interface ICloudBackupStatus {
  state: ICloudBackupState;
  accountStatus: ICloudAccountStatus;
  lastSyncedAt: string | null;
  lastError: string | null;
  lastSyncedFingerprint: string | null;
  authoritativeSide: 'local' | 'remote' | 'in_sync' | null;
  conflict: {
    localModifiedAt: string;
    remoteModifiedAt: string;
    differences: GoogleDriveDiffItem[];
  } | null;
  missingFoodSources: MissingFoodSource[] | null;
}

interface ICloudBackupEnvelope {
  syncVersion: typeof CURRENT_SCHEMA_VERSION;
  exportedAt: string;
  sourceDevice: { model: string; anonymousId: string };
  fingerprint: string;
  data: ExportData;
}

interface ICloudBackupOptions {
  nativeModule?: ICloudBackupNativeModule | null;
  containerIdentifier?: string | null;
  clock?: () => Date;
  deviceModel?: () => string;
  generateDeviceId?: () => string;
}

const STATUS_KEY = 'icloud-backup-status';
const DEVICE_ID_KEY = 'icloud-backup-device-id';
const DEFAULT_STATUS: ICloudBackupStatus = {
  state: 'unavailable',
  accountStatus: 'unavailable',
  lastSyncedAt: null,
  lastError: null,
  lastSyncedFingerprint: null,
  authoritativeSide: null,
  conflict: null,
  missingFoodSources: null,
};

function normalizeExport(data: ExportData): Omit<ExportData, 'exportedAt'> {
  const { exportedAt: _exportedAt, ...content } = data;
  return content;
}

export function fingerprintICloudExport(data: ExportData): string {
  const input = JSON.stringify(normalizeExport(data));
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

function parseEnvelope(json: string): ICloudBackupEnvelope {
  const parsed = JSON.parse(json) as Partial<ICloudBackupEnvelope>;
  if (
    parsed.syncVersion !== CURRENT_SCHEMA_VERSION ||
    typeof parsed.exportedAt !== 'string' ||
    typeof parsed.fingerprint !== 'string' ||
    !parsed.sourceDevice ||
    parsed.data?.version !== CURRENT_BACKUP_VERSION
  ) {
    throw new Error(
      'The iCloud backup uses an unsupported format. Your local data was not changed.'
    );
  }
  return parsed as ICloudBackupEnvelope;
}

function hasLocalContent(data: ExportData): boolean {
  return (
    (data.diaryEntries?.length ?? 0) > 0 ||
    (data.burnEntries?.length ?? 0) > 0 ||
    (data.deletedHealthBurnEntries?.length ?? 0) > 0 ||
    (data.mealCombos?.length ?? 0) > 0 ||
    (data.mealComboItems?.length ?? 0) > 0 ||
    (data.foods ?? []).some((food) => food.source === 'user' || food.source === 'quick_add')
  );
}

function deviceModel(): string {
  const constants = Platform.constants as { Model?: string; model?: string; deviceName?: string };
  return constants?.Model ?? constants?.model ?? constants?.deviceName ?? 'iOS device';
}

function missingSources(error: unknown): MissingFoodSource[] | null {
  return (error as { name?: string })?.name === 'MissingFoodSourcesError'
    ? ((error as { missingSources?: MissingFoodSource[] }).missingSources ?? [])
    : null;
}

export class ICloudBackupService {
  private readonly nativeModule: ICloudBackupNativeModule | null;
  private readonly containerIdentifier: string | null;
  private readonly clock: () => Date;
  private readonly readDeviceModel: () => string;
  private readonly generateDeviceId: () => string;

  constructor(
    private readonly db: SQLiteDatabase,
    options: ICloudBackupOptions = {}
  ) {
    this.nativeModule = options.nativeModule ?? getICloudBackupNativeModule();
    this.containerIdentifier = options.containerIdentifier ?? getICloudContainerIdentifier();
    this.clock = options.clock ?? (() => new Date());
    this.readDeviceModel = options.deviceModel ?? deviceModel;
    this.generateDeviceId =
      options.generateDeviceId ??
      (() => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  }

  async getAvailability(): Promise<ICloudAccountStatus> {
    if (!this.nativeModule || !this.containerIdentifier) return 'unavailable';
    try {
      return await this.nativeModule.getAccountStatus(this.containerIdentifier);
    } catch {
      return 'unavailable';
    }
  }

  async getStatus(): Promise<ICloudBackupStatus> {
    try {
      const stored = await SecureStore.getItemAsync(STATUS_KEY);
      return stored
        ? { ...DEFAULT_STATUS, ...(JSON.parse(stored) as Partial<ICloudBackupStatus>) }
        : DEFAULT_STATUS;
    } catch {
      return DEFAULT_STATUS;
    }
  }

  async syncNow(): Promise<ICloudBackupStatus> {
    const accountStatus = await this.getAvailability();
    const previous = await this.getStatus();
    if (accountStatus !== 'available' || !this.nativeModule || !this.containerIdentifier) {
      return this.persist({
        ...previous,
        state: 'unavailable',
        accountStatus,
        lastError:
          accountStatus === 'signed_out'
            ? 'Sign in to iCloud and enable iCloud Drive, then try again.'
            : 'iCloud backup is not available in this build. Use JSON backup instead.',
      });
    }

    const pending = await this.persist({
      ...previous,
      state: 'pending',
      accountStatus,
      lastError: null,
      missingFoodSources: null,
    });

    try {
      const local = new BackupSerializer(this.db).createData(this.clock().toISOString());
      const localFingerprint = fingerprintICloudExport(local);
      const remoteJson = await this.nativeModule.readBackup(this.containerIdentifier);

      if (!remoteJson) {
        return this.upload(local, localFingerprint, pending);
      }

      const remote = parseEnvelope(remoteJson);
      if (remote.fingerprint === localFingerprint) {
        return this.synced(pending, localFingerprint, 'in_sync');
      }

      if (!previous.lastSyncedFingerprint && !hasLocalContent(local)) {
        this.restore(remote.data);
        return this.synced(pending, remote.fingerprint, 'remote');
      }

      const localChanged = previous.lastSyncedFingerprint !== localFingerprint;
      const remoteChanged = previous.lastSyncedFingerprint !== remote.fingerprint;
      if (previous.lastSyncedFingerprint && remoteChanged && !localChanged) {
        this.restore(remote.data);
        return this.synced(pending, remote.fingerprint, 'remote');
      }
      if (previous.lastSyncedFingerprint && localChanged && !remoteChanged) {
        return this.upload(local, localFingerprint, pending);
      }

      return this.persist({
        ...pending,
        state: 'conflict',
        conflict: {
          localModifiedAt: local.exportedAt,
          remoteModifiedAt: remote.exportedAt,
          differences: buildGoogleDriveDiff(local, remote.data),
        },
      });
    } catch (error) {
      const sources = missingSources(error);
      return this.persist({
        ...previous,
        state: 'error',
        accountStatus,
        lastError:
          sources?.map((source) => source.databaseName).join(', ') ||
          (error instanceof Error
            ? error.message
            : 'iCloud backup failed. Your data was not changed.'),
        missingFoodSources: sources,
      });
    }
  }

  async resolveConflict(choice: ICloudConflictChoice): Promise<ICloudBackupStatus> {
    const previous = await this.getStatus();
    if (!this.nativeModule || !this.containerIdentifier) return this.syncNow();

    try {
      if (choice === 'keep_remote') {
        const remoteJson = await this.nativeModule.readBackup(this.containerIdentifier);
        if (!remoteJson) throw new Error('The iCloud backup no longer exists.');
        const remote = parseEnvelope(remoteJson);
        this.restore(remote.data);
        return this.synced(previous, remote.fingerprint, 'remote');
      }
      const local = new BackupSerializer(this.db).createData(this.clock().toISOString());
      return this.upload(local, fingerprintICloudExport(local), previous);
    } catch (error) {
      return this.persist({
        ...previous,
        state: 'error',
        lastError: error instanceof Error ? error.message : 'iCloud conflict resolution failed.',
      });
    }
  }

  private restore(data: ExportData): void {
    new BackupSerializer(this.db).restoreJson(JSON.stringify(data), 'overwrite');
    refreshStoresAfterRestore();
  }

  private async upload(
    data: ExportData,
    fingerprint: string,
    previous: ICloudBackupStatus
  ): Promise<ICloudBackupStatus> {
    if (!this.nativeModule || !this.containerIdentifier) return previous;
    let anonymousId = await SecureStore.getItemAsync(DEVICE_ID_KEY);
    if (!anonymousId) {
      anonymousId = this.generateDeviceId();
      await SecureStore.setItemAsync(DEVICE_ID_KEY, anonymousId);
    }
    const exportedAt = this.clock().toISOString();
    const envelope: ICloudBackupEnvelope = {
      syncVersion: CURRENT_SCHEMA_VERSION,
      exportedAt,
      sourceDevice: { model: this.readDeviceModel(), anonymousId },
      fingerprint,
      data,
    };
    await this.nativeModule.writeBackup(this.containerIdentifier, JSON.stringify(envelope));
    return this.synced(previous, fingerprint, 'local', exportedAt);
  }

  private synced(
    previous: ICloudBackupStatus,
    fingerprint: string,
    authoritativeSide: 'local' | 'remote' | 'in_sync',
    lastSyncedAt = this.clock().toISOString()
  ): Promise<ICloudBackupStatus> {
    return this.persist({
      ...previous,
      state: 'synced',
      accountStatus: 'available',
      lastSyncedAt,
      lastError: null,
      lastSyncedFingerprint: fingerprint,
      authoritativeSide,
      conflict: null,
      missingFoodSources: null,
    });
  }

  private async persist(status: ICloudBackupStatus): Promise<ICloudBackupStatus> {
    try {
      await SecureStore.setItemAsync(STATUS_KEY, JSON.stringify(status));
    } catch {
      // The current result still reaches the UI when status persistence is unavailable.
    }
    return status;
  }
}
