import type { SQLiteDatabase } from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import { ExportService } from '@/services/export/ExportService';
import { ImportService } from '@/services/import/ImportService';

const DRIVE_API_URL = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3';
const BACKUP_FILE_NAME = 'calorie-tracker-backup.json';
const TOKEN_KEY = 'google-drive-sync-token';
const STATUS_KEY = 'google-drive-sync-status';

export interface GoogleDriveToken {
  accessToken: string;
  expiresAt: string | null;
}

export type GoogleDriveSyncState = 'signed_out' | 'synced' | 'pending' | 'error';

export interface GoogleDriveSyncStatus {
  state: GoogleDriveSyncState;
  lastSyncedAt: string | null;
  lastError: string | null;
}

interface DriveFile {
  id: string;
  modifiedTime?: string;
}

interface DriveFileListResponse {
  files?: DriveFile[];
}

const DEFAULT_STATUS: GoogleDriveSyncStatus = {
  state: 'signed_out',
  lastSyncedAt: null,
  lastError: null,
};

function authHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

function assertOk(response: Response, action: string): void {
  if (!response.ok) {
    throw new Error(`${action} failed (${response.status})`);
  }
}

function isExpired(token: GoogleDriveToken): boolean {
  if (!token.expiresAt) return false;
  return new Date(token.expiresAt).getTime() <= Date.now() + 60_000;
}

function makeMultipartBody(
  metadata: Record<string, unknown>,
  json: string
): {
  boundary: string;
  body: string;
} {
  const boundary = `calorie-tracker-${Date.now().toString(36)}`;
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    json,
    `--${boundary}--`,
    '',
  ].join('\r\n');

  return { boundary, body };
}

function fileQuery(): string {
  return [`name = '${BACKUP_FILE_NAME}'`, "'appDataFolder' in parents", 'trashed = false'].join(
    ' and '
  );
}

export class GoogleDriveSyncService {
  constructor(private db: SQLiteDatabase) {}

  async getStoredToken(): Promise<GoogleDriveToken | null> {
    const stored = await SecureStore.getItemAsync(TOKEN_KEY);
    if (!stored) return null;
    const token = JSON.parse(stored) as GoogleDriveToken;
    return isExpired(token) ? null : token;
  }

  async saveToken(token: GoogleDriveToken): Promise<void> {
    await SecureStore.setItemAsync(TOKEN_KEY, JSON.stringify(token));
    const currentStatus = await this.getStatus();
    await this.saveStatus({
      ...currentStatus,
      state: currentStatus.lastSyncedAt ? currentStatus.state : 'pending',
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
    await this.saveStatus({ ...(await this.getStatus()), state: 'pending', lastError: null });

    try {
      const existingFile = await this.findBackupFile(accessToken);
      if (existingFile) {
        await this.importRemoteBackup(accessToken, existingFile.id);
      }

      const exportedAt = new Date().toISOString();
      const localJson = new ExportService(this.db).exportAsJson();
      await this.uploadBackup(accessToken, localJson, existingFile?.id ?? null, exportedAt);

      const status: GoogleDriveSyncStatus = {
        state: 'synced',
        lastSyncedAt: exportedAt,
        lastError: null,
      };
      await this.saveStatus(status);
      return status;
    } catch (error) {
      const status: GoogleDriveSyncStatus = {
        state: 'error',
        lastSyncedAt: (await this.getStatus()).lastSyncedAt,
        lastError: error instanceof Error ? error.message : 'Sync failed.',
      };
      await this.saveStatus(status);
      return status;
    }
  }

  private async saveStatus(status: GoogleDriveSyncStatus): Promise<void> {
    await SecureStore.setItemAsync(STATUS_KEY, JSON.stringify(status));
  }

  private async findBackupFile(accessToken: string): Promise<DriveFile | null> {
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      fields: 'files(id,name,modifiedTime)',
      pageSize: '1',
      q: fileQuery(),
    });
    const response = await fetch(`${DRIVE_API_URL}/files?${params.toString()}`, {
      headers: authHeaders(accessToken),
    });
    assertOk(response, 'Google Drive backup lookup');
    const data = (await response.json()) as DriveFileListResponse;
    return data.files?.[0] ?? null;
  }

  private async importRemoteBackup(accessToken: string, fileId: string): Promise<void> {
    const response = await fetch(`${DRIVE_API_URL}/files/${fileId}?alt=media`, {
      headers: authHeaders(accessToken),
    });
    assertOk(response, 'Google Drive backup download');
    const json = await response.text();
    const importService = new ImportService(this.db);
    importService.importData(importService.parse(json), 'merge');
  }

  private async uploadBackup(
    accessToken: string,
    json: string,
    fileId: string | null,
    exportedAt: string
  ): Promise<void> {
    const metadata = {
      name: BACKUP_FILE_NAME,
      mimeType: 'application/json',
      appProperties: { exportedAt },
      ...(fileId ? {} : { parents: ['appDataFolder'] }),
    };
    const { boundary, body } = makeMultipartBody(metadata, json);
    const url = fileId
      ? `${DRIVE_UPLOAD_URL}/files/${fileId}?uploadType=multipart&fields=id,modifiedTime`
      : `${DRIVE_UPLOAD_URL}/files?uploadType=multipart&fields=id,modifiedTime`;

    const response = await fetch(url, {
      method: fileId ? 'PATCH' : 'POST',
      headers: {
        ...authHeaders(accessToken),
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    assertOk(response, 'Google Drive backup upload');
  }
}
