import type { CloudBackupFile } from '@/services/sync/CloudBackupSyncService';
import { GoogleDriveStorageProvider } from '@/services/sync/GoogleDriveStorageProvider';
import type { SyncTransport } from './SyncTransport';

/** Google Drive adapter for the shared backup transport contract. */
export class GoogleDriveTransport implements SyncTransport<CloudBackupFile> {
  constructor(
    private readonly accessToken: string,
    private readonly provider = new GoogleDriveStorageProvider()
  ) {}

  async locate(signal?: AbortSignal): Promise<CloudBackupFile | null> {
    return this.provider.findBackup(this.accessToken, signal);
  }

  async pull(reference: CloudBackupFile, signal?: AbortSignal): Promise<string> {
    return this.provider.downloadBackup(this.accessToken, reference, signal);
  }

  async push(
    payload: string,
    options: {
      existingReference: CloudBackupFile | null;
      exportedAt: string;
      signal?: AbortSignal;
    }
  ): Promise<void> {
    await this.provider.uploadBackup(
      this.accessToken,
      payload,
      options.existingReference,
      options.exportedAt,
      options.signal
    );
  }
}
