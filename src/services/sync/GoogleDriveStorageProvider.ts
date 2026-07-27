import type { CloudBackupFile, CloudBackupStorageProvider } from './CloudBackupSyncService';

const DRIVE_API_URL = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_URL = 'https://www.googleapis.com/upload/drive/v3';
const BACKUP_FILE_NAME = 'calorie-tracker-backup.json';

interface DriveFile {
  id: string;
  modifiedTime?: string;
}

interface DriveFileListResponse {
  files?: DriveFile[];
}

function authHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

function assertOk(response: Response, action: string): void {
  if (!response.ok) throw new Error(`${action} failed (${response.status})`);
}

function makeMultipartBody(metadata: Record<string, unknown>, json: string) {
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

export class GoogleDriveStorageProvider implements CloudBackupStorageProvider {
  readonly id = 'google-drive';
  readonly displayName = 'Google Drive';

  async findBackup(accessToken: string): Promise<CloudBackupFile | null> {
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
    const file = data.files?.[0];
    return file ? { id: file.id, modifiedAt: file.modifiedTime } : null;
  }

  async downloadBackup(accessToken: string, file: CloudBackupFile): Promise<string> {
    const response = await fetch(`${DRIVE_API_URL}/files/${file.id}?alt=media`, {
      headers: authHeaders(accessToken),
    });
    assertOk(response, 'Google Drive backup download');
    return response.text();
  }

  async uploadBackup(
    accessToken: string,
    json: string,
    existingFile: CloudBackupFile | null,
    exportedAt: string
  ): Promise<void> {
    const metadata = {
      name: BACKUP_FILE_NAME,
      mimeType: 'application/json',
      appProperties: { exportedAt },
      ...(existingFile ? {} : { parents: ['appDataFolder'] }),
    };
    const { boundary, body } = makeMultipartBody(metadata, json);
    const url = existingFile
      ? `${DRIVE_UPLOAD_URL}/files/${existingFile.id}?uploadType=multipart&fields=id,modifiedTime`
      : `${DRIVE_UPLOAD_URL}/files?uploadType=multipart&fields=id,modifiedTime`;
    const response = await fetch(url, {
      method: existingFile ? 'PATCH' : 'POST',
      headers: {
        ...authHeaders(accessToken),
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    assertOk(response, 'Google Drive backup upload');
  }
}
