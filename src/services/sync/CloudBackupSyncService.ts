import { nextBackupNotificationId, notifyBackupResult } from '@/stores/inAppNotificationStore';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { ExportService } from '@/services/export/ExportService';
import { restoreWithFoodReview } from '@/services/backup/restoreWithFoodReview';
import type { FoodReferenceReview } from '@/services/import/ImportService';
import { ImportService } from '@/services/import/ImportService';
import { refreshStoresAfterRestore } from '@/stores/refreshAfterRestore';

export interface CloudBackupToken {
  accessToken: string;
  expiresAt: string | null;
  refreshToken?: string | null;
}

export type CloudBackupSyncState = 'signed_out' | 'synced' | 'pending' | 'error';

export interface CloudBackupSyncStatus {
  state: CloudBackupSyncState;
  lastSyncedAt: string | null;
  lastError: string | null;
}

export interface CloudBackupFile {
  id: string;
  modifiedAt?: string;
}

export interface CloudBackupStorageProvider {
  readonly id: string;
  readonly displayName: string;
  findBackup(accessToken: string): Promise<CloudBackupFile | null>;
  downloadBackup(accessToken: string, file: CloudBackupFile): Promise<string>;
  uploadBackup(
    accessToken: string,
    json: string,
    existingFile: CloudBackupFile | null,
    exportedAt: string
  ): Promise<void>;
}

const DEFAULT_STATUS: CloudBackupSyncStatus = {
  state: 'signed_out',
  lastSyncedAt: null,
  lastError: null,
};

function isExpired(token: CloudBackupToken): boolean {
  if (!token.expiresAt) return false;
  return new Date(token.expiresAt).getTime() <= Date.now() + 60_000;
}

export class CloudBackupSyncService {
  private readonly tokenKey: string;
  private readonly statusKey: string;

  constructor(
    private db: SQLiteDatabase,
    private provider: CloudBackupStorageProvider,
    private reviewFoodReferences?: FoodReferenceReview
  ) {
    this.tokenKey = `${provider.id}-sync-token`;
    this.statusKey = `${provider.id}-sync-status`;
  }

  async getStoredToken(): Promise<CloudBackupToken | null> {
    const stored = await SecureStore.getItemAsync(this.tokenKey);
    if (!stored) return null;
    const token = JSON.parse(stored) as CloudBackupToken;
    return isExpired(token) ? null : token;
  }

  async saveToken(token: CloudBackupToken): Promise<void> {
    await SecureStore.setItemAsync(this.tokenKey, JSON.stringify(token));
    const currentStatus = await this.getStatus();
    await this.saveStatus({
      ...currentStatus,
      state: currentStatus.lastSyncedAt ? currentStatus.state : 'pending',
      lastError: null,
    });
  }

  async signOut(): Promise<void> {
    await SecureStore.deleteItemAsync(this.tokenKey);
    await this.saveStatus(DEFAULT_STATUS);
  }

  async getStatus(): Promise<CloudBackupSyncStatus> {
    const stored = await SecureStore.getItemAsync(this.statusKey);
    if (!stored) return DEFAULT_STATUS;
    return { ...DEFAULT_STATUS, ...(JSON.parse(stored) as Partial<CloudBackupSyncStatus>) };
  }

  async syncNow(accessToken: string): Promise<CloudBackupSyncStatus> {
    const notificationId = nextBackupNotificationId(this.provider.id);
    try {
      const status = await this.performSyncNow(accessToken);
      notifyBackupResult(notificationId, this.provider.displayName, status);
      return status;
    } catch (error) {
      notifyBackupResult(notificationId, this.provider.displayName, {
        state: 'error',
        lastError: null,
      });
      throw error;
    }
  }

  private async performSyncNow(accessToken: string): Promise<CloudBackupSyncStatus> {
    await this.saveStatus({ ...(await this.getStatus()), state: 'pending', lastError: null });

    try {
      const existingFile = await this.provider.findBackup(accessToken);
      if (existingFile) {
        const json = await this.provider.downloadBackup(accessToken, existingFile);
        const importService = new ImportService(this.db);
        const raw = importService.parse(json);
        await restoreWithFoodReview(
          (policy) => importService.importData(raw, 'merge', policy),
          this.reviewFoodReferences
        );
        refreshStoresAfterRestore();
      }

      const exportedAt = new Date().toISOString();
      const localJson = new ExportService(this.db).exportAsJson();
      await this.provider.uploadBackup(accessToken, localJson, existingFile, exportedAt);

      const status: CloudBackupSyncStatus = {
        state: 'synced',
        lastSyncedAt: exportedAt,
        lastError: null,
      };
      await this.saveStatus(status);
      return status;
    } catch (error) {
      const status: CloudBackupSyncStatus = {
        state: 'error',
        lastSyncedAt: (await this.getStatus()).lastSyncedAt,
        lastError: error instanceof Error ? error.message : 'Sync failed.',
      };
      await this.saveStatus(status);
      return status;
    }
  }

  private async saveStatus(status: CloudBackupSyncStatus): Promise<void> {
    await SecureStore.setItemAsync(this.statusKey, JSON.stringify(status));
  }
}
