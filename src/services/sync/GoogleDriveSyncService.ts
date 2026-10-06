import { nextBackupNotificationId, notifyBackupResult } from '@/stores/inAppNotificationStore';
import type { SQLiteDatabase } from 'expo-sqlite';
import { CURRENT_SCHEMA_VERSION } from '@/db/schema';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { BackupSerializer } from '@/services/backup/BackupSerializer';
import { GoogleDriveTransport } from '@/services/backup/GoogleDriveTransport';
import { CURRENT_BACKUP_VERSION, type ExportData } from '@/services/export/ExportService';
import type { CloudBackupToken } from './CloudBackupSyncService';
import { restoreWithFoodReview } from '@/services/backup/restoreWithFoodReview';
import type { FoodReferenceReview, MissingFoodSource } from '@/services/import/ImportService';
import { refreshStoresAfterRestore } from '@/stores/refreshAfterRestore';
import { GoogleDriveStorageError, GoogleDriveStorageProvider } from './GoogleDriveStorageProvider';
import { buildGoogleDriveDiff, type GoogleDriveDiffItem } from './GoogleDriveDiff';

export type { GoogleDriveDiffItem } from './GoogleDriveDiff';

export type GoogleDriveToken = CloudBackupToken;
export type GoogleDriveSyncState = 'signed_out' | 'synced' | 'pending' | 'conflict' | 'error';
export type GoogleDriveAuthority = 'local' | 'remote' | 'in_sync';
export type GoogleDriveConflictChoice = 'keep_local' | 'keep_remote';
export type GoogleDriveFailureCode =
  | 'network'
  | 'authentication'
  | 'quota'
  | 'invalid_backup'
  | 'missing_food_sources'
  | 'interrupted'
  | 'server'
  | 'unknown';
export type GoogleDriveSyncOutcome = 'success' | 'rolled_back';

export interface GoogleDriveDeviceContext {
  model: string;
  anonymousId: string;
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

export interface GoogleDriveClearAuditEntry {
  attemptedAt: string;
  outcome: 'success' | 'failure';
  error?: string;
}

export interface GoogleDriveSyncStatus {
  state: GoogleDriveSyncState;
  lastSyncedAt: string | null;
  lastAttemptedAt?: string | null;
  lastFailedAt?: string | null;
  lastError: string | null;
  failureCode?: GoogleDriveFailureCode | null;
  retryable?: boolean;
  lastOutcome?: GoogleDriveSyncOutcome | null;
  lastDevice?: GoogleDriveDeviceContext | null;
  authoritativeSide?: GoogleDriveAuthority | null;
  lastSyncedFingerprint?: string | null;
  conflict?: GoogleDriveConflictDetails | null;
  lastResolution?: GoogleDriveConflictResolution | null;
  missingFoodSources?: MissingFoodSource[] | null;
  lastClearedAt?: string | null;
  lastClearAttemptedAt?: string | null;
  lastClearError?: string | null;
  clearAuditLog?: GoogleDriveClearAuditEntry[];
  remoteBackupExists?: boolean | null;
}

interface GoogleDriveBackupEnvelope {
  syncVersion: typeof CURRENT_SCHEMA_VERSION;
  exportedAt: string;
  sourceDevice: GoogleDriveDeviceContext;
  fingerprint: string;
  data: ExportData;
}

interface DevicePlatformConstants {
  Model?: string;
  model?: string;
  deviceName?: string;
}

interface GoogleDriveSyncOptions {
  reviewFoodReferences?: FoodReferenceReview;
  clock?: () => Date;
  deviceModel?: () => string;
  generateDeviceId?: () => string;
  currentAppState?: () => string;
  subscribeToAppState?: (listener: (state: string) => void) => { remove: () => void };
}

const TOKEN_KEY = 'google-drive-sync-token';
const STATUS_KEY = 'google-drive-sync-status';
const DEVICE_ID_KEY = 'google-drive-sync-device-id';
const DEFAULT_STATUS: GoogleDriveSyncStatus = {
  state: 'signed_out',
  lastSyncedAt: null,
  lastAttemptedAt: null,
  lastFailedAt: null,
  lastError: null,
  failureCode: null,
  retryable: false,
  lastOutcome: null,
  lastDevice: null,
  authoritativeSide: null,
  lastSyncedFingerprint: null,
  conflict: null,
  lastResolution: null,
  missingFoodSources: null,
  lastClearedAt: null,
  lastClearAttemptedAt: null,
  lastClearError: null,
  clearAuditLog: [],
  remoteBackupExists: null,
};

const MAX_CLEAR_AUDIT_ENTRIES = 20;

// Settings and automatic sync create separate services for the same database.
const driveOperations = new WeakMap<SQLiteDatabase, Promise<unknown>>();

class LocalDataChangedError extends Error {
  constructor(readonly local: ExportData) {
    super('Local data changed while restoring Google Drive.');
  }
}

class SyncInterruptedError extends Error {
  constructor() {
    super('Sync interrupted');
    this.name = 'SyncInterruptedError';
  }
}

interface UserFacingSyncFailure {
  code: GoogleDriveFailureCode;
  message: string;
  retryable: boolean;
  missingFoodSources?: MissingFoodSource[];
}

function classifySyncFailure(error: unknown): UserFacingSyncFailure {
  if ((error as { name?: string })?.name === 'MissingFoodSourcesError') {
    const missingFoodSources =
      (error as { missingSources?: MissingFoodSource[] }).missingSources ?? [];
    return {
      code: 'missing_food_sources',
      message:
        missingFoodSources.map((source) => source.databaseName).join(', ') ||
        'A required food database is not installed on this device.',
      retryable: false,
      missingFoodSources,
    };
  }
  if (
    error instanceof SyncInterruptedError ||
    (error as { name?: string })?.name === 'AbortError'
  ) {
    return {
      code: 'interrupted',
      message: 'Sync paused when the app moved to the background. Keep the app open and try again.',
      retryable: true,
    };
  }
  if (error instanceof GoogleDriveStorageError) {
    const body = error.responseBody.toLowerCase();
    if (error.status === 401 || (error.status === 403 && body.includes('auth'))) {
      return {
        code: 'authentication',
        message: 'Google Drive access expired. Reconnect Google Drive to continue.',
        retryable: false,
      };
    }
    if (
      error.status === 429 ||
      (error.status === 403 && /(quota|storage|rate.?limit|limit exceeded)/.test(body))
    ) {
      return {
        code: 'quota',
        message:
          'Google Drive storage or request quota was reached. Free space or wait, then try again.',
        retryable: true,
      };
    }
    if (error.status >= 500) {
      return {
        code: 'server',
        message: 'Google Drive is temporarily unavailable. Try again in a moment.',
        retryable: true,
      };
    }
  }
  if (
    error instanceof SyntaxError ||
    /invalid|backup version|backup file|deprecated|sync schema|start fresh/i.test(String(error))
  ) {
    return {
      code: 'invalid_backup',
      message:
        'The Google Drive backup uses a deprecated format. Start fresh by clearing the remote backup; your local data was not changed.',
      retryable: false,
    };
  }
  if (
    error instanceof TypeError ||
    /network|timeout|timed out|connection|offline|fetch/i.test(String(error))
  ) {
    return {
      code: 'network',
      message: 'Couldn’t reach Google Drive. Check your connection and try again.',
      retryable: true,
    };
  }
  return {
    code: 'unknown',
    message: 'Google Drive sync couldn’t finish. Your data was not changed. Try again.',
    retryable: true,
  };
}

function appendClearAuditEntry(
  status: GoogleDriveSyncStatus,
  entry: GoogleDriveClearAuditEntry
): GoogleDriveClearAuditEntry[] {
  return [...(status.clearAuditLog ?? []), entry].slice(-MAX_CLEAR_AUDIT_ENTRIES);
}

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

function normalizeExport(data: ExportData): Omit<ExportData, 'exportedAt'> {
  const { exportedAt: _exportedAt, ...content } = data;
  return content;
}

// This is a change detector, not a security checksum. Two independent 32-bit
// FNV-1a passes keep the persisted identifier compact and deterministic.
function fingerprintExport(data: ExportData): string {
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

function isEnvelope(value: unknown): value is GoogleDriveBackupEnvelope {
  if (!value || typeof value !== 'object') return false;
  const record = value as Partial<GoogleDriveBackupEnvelope>;
  return (
    record.syncVersion === CURRENT_SCHEMA_VERSION &&
    typeof record.exportedAt === 'string' &&
    typeof record.fingerprint === 'string' &&
    Boolean(record.sourceDevice) &&
    (record.data?.version === CURRENT_BACKUP_VERSION || record.data?.version === 8)
  );
}

function parseRemoteBackup(json: string): GoogleDriveBackupEnvelope {
  const parsed = JSON.parse(json) as unknown;
  if (isEnvelope(parsed)) return parsed;
  throw new Error(
    'The cloud backup uses a deprecated sync schema. Start fresh by clearing the remote backup.'
  );
}

function hasLocalContentToProtect(data: ExportData): boolean {
  return (
    (data.diaryEntries?.length ?? 0) > 0 ||
    (data.burnEntries?.length ?? 0) > 0 ||
    (data.deletedHealthBurnEntries?.length ?? 0) > 0 ||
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
  private currentAppState: () => string;
  private subscribeToAppState: (listener: (state: string) => void) => { remove: () => void };

  constructor(
    private db: SQLiteDatabase,
    private options: GoogleDriveSyncOptions = {}
  ) {
    this.clock = options.clock ?? (() => new Date());
    this.deviceModel = options.deviceModel ?? defaultDeviceModel;
    this.generateDeviceId = options.generateDeviceId ?? defaultDeviceId;
    this.currentAppState = options.currentAppState ?? (() => AppState.currentState);
    this.subscribeToAppState =
      options.subscribeToAppState ?? ((listener) => AppState.addEventListener('change', listener));
  }

  async getStoredToken(): Promise<GoogleDriveToken | null> {
    try {
      const stored = await SecureStore.getItemAsync(TOKEN_KEY);
      if (!stored) return null;
      const token = JSON.parse(stored) as GoogleDriveToken;
      return isExpired(token) ? null : token;
    } catch {
      return null;
    }
  }

  async getAccessToken(
    refreshAccessToken?: (cachedAccessToken: string) => Promise<string | null>
  ): Promise<string | null> {
    const storedToken = await this.getStoredToken();
    if (!storedToken) return null;
    if (!refreshAccessToken) return storedToken.accessToken;

    try {
      const refreshedAccessToken = await refreshAccessToken(storedToken.accessToken);
      if (!refreshedAccessToken) return storedToken.accessToken;
      if (refreshedAccessToken !== storedToken.accessToken) {
        await this.saveToken({
          ...storedToken,
          accessToken: refreshedAccessToken,
          expiresAt: null,
        });
      }
      return refreshedAccessToken;
    } catch {
      // The Drive request remains the source of truth. A transient SDK refresh error may leave
      // the cached access token usable; a real revocation is classified from Drive's 401 below.
      return storedToken.accessToken;
    }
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
    const previous = await this.safeGetStatus();
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await this.saveStatus({
      ...DEFAULT_STATUS,
      lastClearedAt: previous.lastClearedAt ?? null,
      lastClearAttemptedAt: previous.lastClearAttemptedAt ?? null,
      lastClearError: previous.lastClearError ?? null,
      clearAuditLog: previous.clearAuditLog ?? [],
    });
  }

  async clearRemoteData(accessToken: string): Promise<GoogleDriveSyncStatus> {
    return this.runExclusive(() => this.performClearRemoteData(accessToken));
  }

  private async performClearRemoteData(accessToken: string): Promise<GoogleDriveSyncStatus> {
    const previous = await this.safeGetStatus();
    const attemptedAt = this.clock().toISOString();

    try {
      const existingFile = await this.provider.findBackup(accessToken);
      if (existingFile) {
        await this.provider.deleteBackup(accessToken, existingFile);
      }
      const status: GoogleDriveSyncStatus = {
        ...previous,
        state: 'pending',
        lastSyncedAt: null,
        lastAttemptedAt: null,
        lastError: null,
        failureCode: null,
        retryable: false,
        lastOutcome: null,
        authoritativeSide: null,
        lastSyncedFingerprint: null,
        conflict: null,
        lastResolution: null,
        lastClearedAt: attemptedAt,
        lastClearAttemptedAt: attemptedAt,
        lastClearError: null,
        clearAuditLog: appendClearAuditEntry(previous, {
          attemptedAt,
          outcome: 'success',
        }),
        remoteBackupExists: false,
      };
      await this.safeSaveStatus(status);
      return status;
    } catch (error) {
      const failure = classifySyncFailure(error);
      const message = `${failure.message} Your local data and Google Drive connection were not changed.`;
      await this.safeSaveStatus({
        ...previous,
        lastClearAttemptedAt: attemptedAt,
        lastClearError: message,
        clearAuditLog: appendClearAuditEntry(previous, {
          attemptedAt,
          outcome: 'failure',
          error: message,
        }),
      });
      throw new Error(message);
    }
  }

  async getStatus(): Promise<GoogleDriveSyncStatus> {
    const stored = await SecureStore.getItemAsync(STATUS_KEY);
    if (!stored) return DEFAULT_STATUS;
    return { ...DEFAULT_STATUS, ...(JSON.parse(stored) as Partial<GoogleDriveSyncStatus>) };
  }

  async refreshRemoteBackupPresence(accessToken: string): Promise<GoogleDriveSyncStatus> {
    const existingFile = await this.provider.findBackup(accessToken);
    const previous = await this.safeGetStatus();
    const status = { ...previous, remoteBackupExists: Boolean(existingFile) };
    await this.safeSaveStatus(status);
    return status;
  }

  async syncNow(accessToken: string): Promise<GoogleDriveSyncStatus> {
    const notificationId = nextBackupNotificationId('Google Drive');
    try {
      const status = await this.runExclusive(() => this.performSyncNow(accessToken));
      notifyBackupResult(notificationId, 'Google Drive', status);
      return status;
    } catch (error) {
      notifyBackupResult(notificationId, 'Google Drive', { state: 'error', lastError: null });
      throw error;
    }
  }

  private async performSyncNow(accessToken: string): Promise<GoogleDriveSyncStatus> {
    const previous = await this.safeGetStatus();
    let remoteBackupExists = previous.remoteBackupExists ?? null;
    const attemptedAt = this.clock().toISOString();
    const isInactive = (state: string) => state === 'background' || state === 'inactive';
    let interrupted = false;
    try {
      interrupted = isInactive(this.currentAppState());
    } catch {
      // If AppState is temporarily unavailable, the network and transaction guards still apply.
    }
    const abortController = new AbortController();
    let subscription: { remove: () => void } = { remove: () => undefined };
    try {
      subscription = this.subscribeToAppState((state) => {
        if (isInactive(state)) {
          interrupted = true;
          abortController.abort();
        }
      });
    } catch {
      // A missing native AppState listener must not make sync itself unavailable.
    }
    const ensureActive = () => {
      if (interrupted) throw new SyncInterruptedError();
    };
    const attemptStatus: GoogleDriveSyncStatus = {
      ...previous,
      state: 'pending',
      lastAttemptedAt: attemptedAt,
      lastError: null,
      failureCode: null,
      retryable: false,
      missingFoodSources: null,
    };
    await this.safeSaveStatus(attemptStatus);

    try {
      ensureActive();
      const local = this.exportData();
      const localFingerprint = fingerprintExport(local);
      const localDevice = await this.getDeviceContext();
      const transport = new GoogleDriveTransport(accessToken, this.provider);
      const existingFile = await transport.locate(abortController.signal);
      remoteBackupExists = Boolean(existingFile);
      ensureActive();

      if (!existingFile) {
        return await this.uploadLocal(
          transport,
          null,
          local,
          localFingerprint,
          localDevice,
          attemptStatus,
          null,
          abortController.signal
        );
      }

      const remote = parseRemoteBackup(await transport.pull(existingFile, abortController.signal));
      ensureActive();
      if (remote.fingerprint === localFingerprint) {
        const status = this.syncedStatus(
          attemptStatus,
          remote.fingerprint,
          remote.sourceDevice,
          'in_sync'
        );
        await this.safeSaveStatus(status);
        return status;
      }

      // Clearing Android app data removes the persisted sync baseline but setup creates a new
      // target before the user can return to Settings. An otherwise-empty local database is a
      // restore candidate, not an independently edited copy, so recover Drive before considering
      // the two sides a conflict. Real local diary/custom-food data is still protected.
      const localChanged = previous.lastSyncedFingerprint !== localFingerprint;
      const remoteChanged = previous.lastSyncedFingerprint !== remote.fingerprint;
      if (
        (!previous.lastSyncedFingerprint && !hasLocalContentToProtect(local)) ||
        (previous.lastSyncedFingerprint && remoteChanged && !localChanged)
      ) {
        return await this.restoreRemote(remote, localFingerprint, attemptStatus, ensureActive);
      }
      if (previous.lastSyncedFingerprint && localChanged && !remoteChanged) {
        return await this.uploadLocal(
          transport,
          existingFile,
          local,
          localFingerprint,
          localDevice,
          attemptStatus,
          null,
          abortController.signal
        );
      }

      return await this.saveConflict(attemptStatus, this.exportData(), remote);
    } catch (error) {
      const failure = classifySyncFailure(error);
      const status: GoogleDriveSyncStatus = {
        ...previous,
        state: 'error',
        lastAttemptedAt: attemptedAt,
        lastFailedAt: this.clock().toISOString(),
        lastError: failure.message,
        failureCode: failure.code,
        retryable: failure.retryable,
        lastOutcome: 'rolled_back',
        missingFoodSources: failure.missingFoodSources ?? null,
        remoteBackupExists,
      };
      await this.safeSaveStatus(status);
      return status;
    } finally {
      try {
        subscription.remove();
      } catch {
        // Listener cleanup is best-effort and must never reject the user action.
      }
    }
  }

  async resolveConflict(
    accessToken: string,
    choice: GoogleDriveConflictChoice
  ): Promise<GoogleDriveSyncStatus> {
    const notificationId = nextBackupNotificationId('Google Drive');
    try {
      const status = await this.runExclusive(() =>
        this.performResolveConflict(accessToken, choice)
      );
      notifyBackupResult(notificationId, 'Google Drive', status);
      return status;
    } catch (error) {
      notifyBackupResult(notificationId, 'Google Drive', { state: 'error', lastError: null });
      throw error;
    }
  }

  private async performResolveConflict(
    accessToken: string,
    choice: GoogleDriveConflictChoice
  ): Promise<GoogleDriveSyncStatus> {
    const previous = await this.safeGetStatus();
    const resolvedAt = this.clock().toISOString();
    try {
      const localFingerprint = fingerprintExport(this.exportData());
      const transport = new GoogleDriveTransport(accessToken, this.provider);
      const existingFile = await transport.locate();
      if (choice === 'keep_remote') {
        if (!existingFile) throw new Error('The Google Drive backup no longer exists.');
        const remote = parseRemoteBackup(await transport.pull(existingFile));
        const restored = await this.restoreRemote(remote, localFingerprint, previous);
        if (restored.state === 'conflict') return restored;
        const status: GoogleDriveSyncStatus = {
          ...restored,
          lastResolution: { choice, resolvedAt },
        };
        await this.safeSaveStatus(status);
        return status;
      }

      const local = this.exportData();
      const fingerprint = fingerprintExport(local);
      const device = await this.getDeviceContext();
      return await this.uploadLocal(transport, existingFile, local, fingerprint, device, previous, {
        choice,
        resolvedAt,
      });
    } catch (error) {
      const failure = classifySyncFailure(error);
      const status: GoogleDriveSyncStatus = {
        ...previous,
        state: 'error',
        lastAttemptedAt: resolvedAt,
        lastFailedAt: this.clock().toISOString(),
        lastError: failure.message,
        failureCode: failure.code,
        retryable: failure.retryable,
        lastOutcome: 'rolled_back',
        missingFoodSources: failure.missingFoodSources ?? null,
      };
      await this.safeSaveStatus(status);
      return status;
    }
  }

  private runExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const previous = driveOperations.get(this.db) ?? Promise.resolve();
    const result = previous.catch(() => undefined).then(operation);
    driveOperations.set(this.db, result);
    void result
      .finally(() => {
        if (driveOperations.get(this.db) === result) driveOperations.delete(this.db);
      })
      .catch(() => undefined);
    return result;
  }

  private async saveConflict(
    previous: GoogleDriveSyncStatus,
    local: ExportData,
    remote: GoogleDriveBackupEnvelope
  ): Promise<GoogleDriveSyncStatus> {
    const status: GoogleDriveSyncStatus = {
      ...previous,
      state: 'conflict',
      lastError: null,
      authoritativeSide: null,
      remoteBackupExists: true,
      conflict: {
        localModifiedAt: local.exportedAt,
        remoteModifiedAt: remote.exportedAt,
        remoteDevice: remote.sourceDevice,
        differences: buildGoogleDriveDiff(local, remote.data),
      },
    };
    await this.safeSaveStatus(status);
    return status;
  }

  private async restoreRemote(
    remote: GoogleDriveBackupEnvelope,
    expectedFingerprint: string,
    previous: GoogleDriveSyncStatus,
    ensureActive: () => void = () => undefined
  ): Promise<GoogleDriveSyncStatus> {
    try {
      await this.importData(remote.data, () => {
        ensureActive();
        // This callback runs again after any asynchronous food review. Export and
        // overwrite are synchronous, so diary writes cannot interleave with the guard.
        const current = this.exportData();
        if (fingerprintExport(current) !== expectedFingerprint) {
          throw new LocalDataChangedError(current);
        }
      });
    } catch (error) {
      if (error instanceof LocalDataChangedError) {
        return this.saveConflict(previous, error.local, remote);
      }
      throw error;
    }
    const status = this.syncedStatus(previous, remote.fingerprint, remote.sourceDevice, 'remote');
    await this.safeSaveStatus(status);
    return status;
  }

  private exportData(): ExportData {
    return new BackupSerializer(this.db).createData(this.clock().toISOString());
  }

  private async importData(
    data: ExportData,
    ensureActive: () => void = () => undefined
  ): Promise<void> {
    const serializer = new BackupSerializer(this.db);
    const raw = serializer.deserialize(JSON.stringify(data));
    await restoreWithFoodReview((policy) => {
      ensureActive();
      return serializer.restore(raw, 'overwrite', policy);
    }, this.options.reviewFoodReferences);
    refreshStoresAfterRestore();
  }

  private async uploadLocal(
    transport: GoogleDriveTransport,
    existingFile: { id: string; modifiedAt?: string } | null,
    data: ExportData,
    fingerprint: string,
    device: GoogleDriveDeviceContext,
    previous: GoogleDriveSyncStatus,
    resolution: GoogleDriveConflictResolution | null = null,
    signal?: AbortSignal
  ): Promise<GoogleDriveSyncStatus> {
    const exportedAt = this.clock().toISOString();
    const envelope: GoogleDriveBackupEnvelope = {
      syncVersion: CURRENT_SCHEMA_VERSION,
      exportedAt,
      sourceDevice: device,
      fingerprint,
      data,
    };
    await transport.push(JSON.stringify(envelope), {
      existingReference: existingFile,
      exportedAt,
      signal,
    });
    const status: GoogleDriveSyncStatus = {
      ...this.syncedStatus(previous, fingerprint, device, 'local'),
      lastSyncedAt: exportedAt,
      lastResolution: resolution ?? previous.lastResolution ?? null,
    };
    await this.safeSaveStatus(status);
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
      lastAttemptedAt: previous.lastAttemptedAt ?? this.clock().toISOString(),
      lastError: null,
      failureCode: null,
      retryable: false,
      missingFoodSources: null,
      remoteBackupExists: true,
      lastOutcome: 'success',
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

  private async safeGetStatus(): Promise<GoogleDriveSyncStatus> {
    try {
      return await this.getStatus();
    } catch {
      return DEFAULT_STATUS;
    }
  }

  private async safeSaveStatus(status: GoogleDriveSyncStatus): Promise<void> {
    try {
      await this.saveStatus(status);
    } catch {
      // Sync results must still reach the UI when secure status persistence is unavailable.
    }
  }
}
