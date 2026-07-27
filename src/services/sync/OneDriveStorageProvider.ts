import type { CloudBackupFile, CloudBackupStorageProvider } from './CloudBackupSyncService';

const GRAPH_API_URL = 'https://graph.microsoft.com/v1.0';
const BACKUP_FILE_NAME = 'calorie-tracker-backup.json';
const BACKUP_PATH = `/me/drive/special/approot:/${BACKUP_FILE_NAME}`;

function authHeaders(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

function assertOk(response: Response, action: string): void {
  if (!response.ok) throw new Error(`${action} failed (${response.status})`);
}

export class OneDriveStorageProvider implements CloudBackupStorageProvider {
  readonly id = 'onedrive';
  readonly displayName = 'OneDrive';

  async findBackup(accessToken: string): Promise<CloudBackupFile | null> {
    const response = await fetch(`${GRAPH_API_URL}${BACKUP_PATH}?$select=id,lastModifiedDateTime`, {
      headers: authHeaders(accessToken),
    });
    if (response.status === 404) return null;
    assertOk(response, 'OneDrive backup lookup');
    const file = (await response.json()) as { id: string; lastModifiedDateTime?: string };
    return { id: file.id, modifiedAt: file.lastModifiedDateTime };
  }

  async downloadBackup(accessToken: string): Promise<string> {
    const response = await fetch(`${GRAPH_API_URL}${BACKUP_PATH}:/content`, {
      headers: authHeaders(accessToken),
    });
    assertOk(response, 'OneDrive backup download');
    return response.text();
  }

  async uploadBackup(accessToken: string, json: string): Promise<void> {
    const response = await fetch(`${GRAPH_API_URL}${BACKUP_PATH}:/content`, {
      method: 'PUT',
      headers: {
        ...authHeaders(accessToken),
        'Content-Type': 'application/json',
      },
      body: json,
    });
    assertOk(response, 'OneDrive backup upload');
  }
}
