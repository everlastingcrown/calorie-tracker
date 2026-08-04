import type { SQLiteDatabase } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { ExportService } from '@/services/export/ExportService';
import { ImportService } from '@/services/import/ImportService';
import type { ExportData } from '@/services/export/ExportService';
import type { CloudBackupToken } from './CloudBackupSyncService';
import { GoogleDriveStorageProvider } from './GoogleDriveStorageProvider';

export type GoogleDriveToken = CloudBackupToken;
export type GoogleDriveSyncState = 'signed_out' | 'synced' | 'pending' | 'conflict' | 'error';
export type GoogleDriveAuthority = 'local' | 'remote' | 'in_sync';
export type GoogleDriveConflictChoice = 'keep_local' | 'keep_remote';

export interface GoogleDriveDeviceContext {
  model: string;
  anonymousId: string;
}

export interface GoogleDriveDiffItem {
  label: string;
  localCount: number;
  remoteCount: number;
  changedCount: number;
}

export interface GoogleDriveConflictDetails {
  localModifiedAt: string;
  remoteModifiedAt: string;
  remoteDevice: GoogleDriveDeviceContext;
  differences: GoogleDriveDiffItem[];
}

export interface GoogleDriveConflictResolution {
  choice: GoogleDriveConflictChoice;
  resolvedAt: string;
}

export interface GoogleDriveSyncStatus {
  state: GoogleDriveSyncState;
  lastSyncedAt: string | null;
  lastError: string | null;
  lastDevice?: GoogleDriveDeviceContext | null;
  authoritativeSide?: GoogleDriveAuthority | null;
  lastSyncedFingerprint?: string | null;
  conflict?: GoogleDriveConflictDetails | null;
  lastResolution?: GoogleDriveConflictResolution | null;
}

interface GoogleDriveBackupEnvelope {
  syncVersion: 1;
  exportedAt: string;
  sourceDevice: GoogleDriveDeviceContext;
  fingerprint: string;
  data: ExportData;
  legacy?: boolean;
}

interface DevicePlatformConstants {
  Model?: string;
  model?: string;
  deviceName?: string;
}

interface GoogleDriveSyncOptions {
  clock?: () => Date;
  deviceModel?: () => string;
  generateDeviceId?: () => string;
}

const TOKEN_KEY = 'google-drive-sync-token';
const STATUS_KEY = 'google-drive-sync-status';
const DEVICE_ID_KEY = 'google-drive-sync-device-id';
const LEGACY_DEVICE: GoogleDriveDeviceContext = {
  model: 'Unknown device (legacy backup)',
  anonymousId: 'legacy',
};
const DEFAULT_STATUS: GoogleDriveSyncStatus = {
  state: 'signed_out',
  lastSyncedAt: null,
  lastError: null,
  lastDevice: null,
  authoritativeSide: null,
  lastSyncedFingerprint: null,
  conflict: null,
  lastResolution: null,
};

function isExpired(token: GoogleDriveToken): boolean {
  if (!token.expiresAt) return false;
  return new Date(token.expiresAt).getTime() <= Date.now() + 60_000;
}

function defaultDeviceModel(): string {
  const constants = Platform.constants as DevicePlatformConstants | undefined;
  return constants?.Model ?? constants?.model ?? constants?.deviceName ?? `${Platform.OS} device`;
}

function defaultDeviceId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function normalizeExport(
  data: ExportData,
  includeAppPreferences = true
): Omit<ExportData, 'exportedAt'> {
  const { exportedAt: _exportedAt, ...content } = data;
  if (includeAppPreferences) return content;
  const { appPreferences: _appPreferences, ...legacyContent } = content;
  return legacyContent as Omit<ExportData, 'exportedAt'>;
}

// This is a change detector, not a security checksum. Two independent 32-bit
// FNV-1a passes keep the persisted identifier compact and deterministic.
function fingerprintExport(data: ExportData, includeAppPreferences = true): string {
  const input = JSON.stringify(normalizeExport(data, includeAppPreferences));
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

function isEnvelope(value: unknown): value is GoogleDriveBackupEnvelope {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<GoogleDriveBackupEnvelope>;
  return (
    record.syncVersion === 1 &&
    typeof record.exportedAt === 'string' &&
    typeof record.fingerprint === 'string' &&
    Boolean(record.sourceDevice) &&
    Boolean(record.data)
  );
}

function parseRemoteBackup(json: string): GoogleDriveBackupEnvelope {
  const parsed = JSON.parse(json) as unknown;
  if (isEnvelope(parsed)) return parsed;

  // Backups created before two-way sync stored the export directly.
  const data = parsed as ExportData;
  return {
    syncVersion: 1,
    exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : new Date(0).toISOString(),
    sourceDevice: LEGACY_DEVICE,
    fingerprint: fingerprintExport(data, false),
    data,
    legacy: true,
  };
}

function changedIds(local: Array<{ id: string }>, remote: Array<{ id: string }>): number {
  const localById = new Map(local.map((item) => [item.id, JSON.stringify(item)]));
  const remoteById = new Map(remote.map((item) => [item.id, JSON.stringify(item)]));
  const ids = new Set([...localById.keys(), ...remoteById.keys()]);
  let changed = 0;
  for (const id of ids) {
    if (localById.get(id) !== remoteById.get(id)) changed++;
  }
  return changed;
}

function buildDiff(local: ExportData, remote: ExportData): GoogleDriveDiffItem[] {
  const groups: Array<[string, Array<{ id: string }>, Array<{ id: string }>]> = [
    ['Diary entries', local.diaryEntries ?? [], remote.diaryEntries ?? []],
    ['Burn entries', local.burnEntries ?? [], remote.burnEntries ?? []],
    [
      'Custom foods',
      (local.foods ?? []).filter((food) => food.source === 'user'),
      (remote.foods ?? []).filter((food) => food.source === 'user'),
    ],
    ['Saved meals', local.mealCombos ?? [], remote.mealCombos ?? []],
    ['Calorie targets', local.targets ?? [], remote.targets ?? []],
  ];
  const differences = groups.map(([label, localItems, remoteItems]) => ({
    label,
    localCount: localItems.length,
    remoteCount: remoteItems.length,
    changedCount: changedIds(localItems, remoteItems),
  }));
  const settingsChanged =
    JSON.stringify([local.userProfile, local.appPreferences]) ===
    JSON.stringify([remote.userProfile, remote.appPreferences])
      ? 0
      : 1;
  differences.push({
    label: 'Settings',
    localCount: local.userProfile ? 1 : 0,
    remoteCount: remote.userProfile ? 1 : 0,
    changedCount: settingsChanged,
  });
  return differences.filter((item) => item.changedCount > 0);
}

function hasLocalContentToProtect(data: ExportData): boolean {
  return (
    (data.diaryEntries?.length ?? 0) > 0 ||
    (data.burnEntries?.length ?? 0) > 0 ||
    (data.mealCombos?.length ?? 0) > 0 ||
    (data.mealComboItems?.length ?? 0) > 0 ||
    (data.foods ?? []).some((food) => food.source === 'user' || food.source === 'quick_add')
  );
}

export class GoogleDriveSyncService {
  private provider = new GoogleDriveStorageProvider();
  private clock: () => Date;
  private deviceModel: () => string;
  private generateDeviceId: () => string;

  constructor(
    private db: SQLiteDatabase,
    options: GoogleDriveSyncOptions = {}
  ) {
    this.clock = options.clock ?? (() => new Date());
    this.deviceModel = options.deviceModel ?? defaultDeviceModel;
    this.generateDeviceId = options.generateDeviceId ?? defaultDeviceId;
  }

  async getStoredToken(): Promise<GoogleDriveToken | null> {
    const stored = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!stored) return null;
    const token = JSON.parse(stored) as GoogleDriveToken;
    return isExpired(token) ? null : token;
  }

  async saveToken(token: GoogleDriveToken): Promise<void> {
    await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(token));
    const status = await this.getStatus();
    await this.saveStatus({
      ...status,
      state: status.lastSyncedAt ? status.state : 'pending',
      lastError: null,
    });
  }

  async signOut(): Promise<void> {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await this.saveStatus(DEFAULT_STATUS);
  }

  async getStatus(): Promise<GoogleDriveSyncStatus> {
    const stored = await SecureStore.getItemAsync(STATUS_KEY);
    if (!stored) return DEFAULT_STATUS;
    return { ...DEFAULT_STATUS, ...(JSON.parse(stored) as Partial<GoogleDriveSyncStatus>) };
  }

  async syncNow(accessToken: string): Promise<GoogleDriveSyncStatus> {
    const previous = await this.getStatus();
    await this.saveStatus({ ...previous, state: 'pending', lastError: null });

    try {
      const local = this.exportData();
      const localFingerprint = fingerprintExport(local);
      const localDevice = await this.getDeviceContext();
      const existingFile = await this.provider.findBackup(accessToken);

      if (!existingFile) {
        return await this.uploadLocal(
          accessToken,
          null,
          local,
          localFingerprint,
          localDevice,
          previous
        );
      }

      const remote = parseRemoteBackup(
        await this.provider.downloadBackup(accessToken, existingFile)
      );
      if (remote.legacy && remote.fingerprint === fingerprintExport(local, false)) {
        return await this.uploadLocal(
          accessToken,
          existingFile,
          local,
          localFingerprint,
          localDevice,
          previous
        );
      }
      if (remote.fingerprint === localFingerprint) {
        const status = this.syncedStatus(
          previous,
          remote.fingerprint,
          remote.sourceDevice,
          'in_sync'
        );
        await this.saveStatus(status);
        return status;
      }

      // Clearing Android app data removes the persisted sync baseline but setup creates a new
      // target before the user can return to Settings. An otherwise-empty local database is a
      // restore candidate, not an independently edited copy, so recover Drive before considering
      // the two sides a conflict. Real local diary/custom-food data is still protected.
      if (!previous.lastSyncedFingerprint && !hasLocalContentToProtect(local)) {
        this.importData(remote.data);
        const status = this.syncedStatus(
          previous,
          remote.fingerprint,
          remote.sourceDevice,
          'remote'
        );
        await this.saveStatus(status);
        return status;
      }

      const localChanged = previous.lastSyncedFingerprint !== localFingerprint;
      const remoteChanged = previous.lastSyncedFingerprint !== remote.fingerprint;
      if (previous.lastSyncedFingerprint && remoteChanged && !localChanged) {
        this.importData(remote.data);
        const status = this.syncedStatus(
          previous,
          remote.fingerprint,
          remote.sourceDevice,
          'remote'
        );
        await this.saveStatus(status);
        return status;
      }
      if (previous.lastSyncedFingerprint && localChanged && !remoteChanged) {
        return await this.uploadLocal(
          accessToken,
          existingFile,
          local,
          localFingerprint,
          localDevice,
          previous
        );
      }

      const status: GoogleDriveSyncStatus = {
        ...previous,
        state: 'conflict',
        lastError: null,
        authoritativeSide: null,
        conflict: {
          localModifiedAt: local.exportedAt,
          remoteModifiedAt: remote.exportedAt,
          remoteDevice: remote.sourceDevice,
          differences: buildDiff(local, remote.data),
        },
      };
      await this.saveStatus(status);
      return status;
    } catch (error) {
      const status: GoogleDriveSyncStatus = {
        ...previous,
        state: 'error',
        lastError: error instanceof Error ? error.message : 'Sync failed.',
      };
      await this.saveStatus(status);
      return status;
    }
  }

  async resolveConflict(
    accessToken: string,
    choice: GoogleDriveConflictChoice
  ): Promise<GoogleDriveSyncStatus> {
    const previous = await this.getStatus();
    const resolvedAt = this.clock().toISOString();
    try {
      const existingFile = await this.provider.findBackup(accessToken);
      if (choice === 'keep_remote') {
        if (!existingFile) throw new Error('The Google Drive backup no longer exists.');
        const remote = parseRemoteBackup(
          await this.provider.downloadBackup(accessToken, existingFile)
        );
        this.importData(remote.data);
        const status: GoogleDriveSyncStatus = {
          ...this.syncedStatus(previous, remote.fingerprint, remote.sourceDevice, 'remote'),
          lastResolution: { choice, resolvedAt },
        };
        await this.saveStatus(status);
        return status;
      }

      const local = this.exportData();
      const fingerprint = fingerprintExport(local);
      const device = await this.getDeviceContext();
      return await this.uploadLocal(
        accessToken,
        existingFile,
        local,
        fingerprint,
        device,
        previous,
        {
          choice,
          resolvedAt,
        }
      );
    } catch (error) {
      const status: GoogleDriveSyncStatus = {
        ...previous,
        state: 'error',
        lastError: error instanceof Error ? error.message : 'Conflict resolution failed.',
      };
      await this.saveStatus(status);
      return status;
    }
  }

  private exportData(): ExportData {
    return JSON.parse(new ExportService(this.db).exportAsJson()) as ExportData;
  }

  private importData(data: ExportData): void {
    const importer = new ImportService(this.db);
    importer.importData(importer.parse(JSON.stringify(data)), 'overwrite');
  }

  private async uploadLocal(
    accessToken: string,
    existingFile: { id: string; modifiedAt?: string } | null,
    data: ExportData,
    fingerprint: string,
    device: GoogleDriveDeviceContext,
    previous: GoogleDriveSyncStatus,
    resolution: GoogleDriveConflictResolution | null = null
  ): Promise<GoogleDriveSyncStatus> {
    const exportedAt = this.clock().toISOString();
    const envelope: GoogleDriveBackupEnvelope = {
      syncVersion: 1,
      exportedAt,
      sourceDevice: device,
      fingerprint,
      data,
    };
    await this.provider.uploadBackup(
      accessToken,
      JSON.stringify(envelope),
      existingFile,
      exportedAt
    );
    const status: GoogleDriveSyncStatus = {
      ...this.syncedStatus(previous, fingerprint, device, 'local'),
      lastSyncedAt: exportedAt,
      lastResolution: resolution ?? previous.lastResolution ?? null,
    };
    await this.saveStatus(status);
    return status;
  }

  private syncedStatus(
    previous: GoogleDriveSyncStatus,
    fingerprint: string,
    device: GoogleDriveDeviceContext,
    authority: GoogleDriveAuthority
  ): GoogleDriveSyncStatus {
    return {
      ...previous,
      state: 'synced',
      lastSyncedAt: this.clock().toISOString(),
      lastError: null,
      lastDevice: device,
      authoritativeSide: authority,
      lastSyncedFingerprint: fingerprint,
      conflict: null,
    };
  }

  private async getDeviceContext(): Promise<GoogleDriveDeviceContext> {
    let anonymousId = await SecureStore.getItemAsync(DEVICE_ID_KEY);
    if (!anonymousId) {
      anonymousId = this.generateDeviceId();
      await SecureStore.setItemAsync(DEVICE_ID_KEY, anonymousId);
    }
    return { model: this.deviceModel(), anonymousId };
  }

  private async saveStatus(status: GoogleDriveSyncStatus): Promise<void> {
    await SecureStore.setItemAsync(STATUS_KEY, JSON.stringify(status));
  }
}
