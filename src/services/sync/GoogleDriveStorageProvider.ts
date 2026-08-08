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

export class GoogleDriveStorageError extends Error {
  constructor(
    action: string,
    readonly status: number,
    readonly responseBody: string
  ) {
    super(`${action} failed`);
    this.name = 'GoogleDriveStorageError';
  }
}

function authHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

async function assertOk(response: Response, action: string): Promise<void> {
  if (!response.ok) {
    let responseBody = '';
    try {
      responseBody = await response.text();
    } catch {
      // The HTTP status is enough to classify the failure when the body is unavailable.
    }
    throw new GoogleDriveStorageError(action, response.status, responseBody);
  }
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

  async findBackup(accessToken: string, signal?: AbortSignal): Promise<CloudBackupFile | null> {
    const params = new URLSearchParams({
      spaces: 'appDataFolder',
      fields: 'files(id,name,modifiedTime)',
      pageSize: '1',
      q: fileQuery(),
    });
    const response = await fetch(`${DRIVE_API_URL}/files?${params.toString()}`, {
      headers: authHeaders(accessToken),
      signal,
    });
    await assertOk(response, 'Google Drive backup lookup');
    const data = (await response.json()) as DriveFileListResponse;
    const file = data.files?.[0];
    return file ? { id: file.id, modifiedAt: file.modifiedTime } : null;
  }

  async downloadBackup(
    accessToken: string,
    file: CloudBackupFile,
    signal?: AbortSignal
  ): Promise<string> {
    const response = await fetch(`${DRIVE_API_URL}/files/${file.id}?alt=media`, {
      headers: authHeaders(accessToken),
      signal,
    });
    await assertOk(response, 'Google Drive backup download');
    return response.text();
  }

  async uploadBackup(
    accessToken: string,
    json: string,
    existingFile: CloudBackupFile | null,
    exportedAt: string,
    signal?: AbortSignal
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
      signal,
    });
    await assertOk(response, 'Google Drive backup upload');
  }

  async deleteBackup(
    accessToken: string,
    file: CloudBackupFile,
    signal?: AbortSignal
  ): Promise<void> {
    const response = await fetch(`${DRIVE_API_URL}/files/${file.id}`, {
      method: 'DELETE',
      headers: authHeaders(accessToken),
      signal,
    });
    // A concurrent removal has already produced the requested end state.
    if (response.status !== 404) {
      await assertOk(response, 'Google Drive backup deletion');
    }
  }
}
