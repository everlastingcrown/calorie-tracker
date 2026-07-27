import type { SQLiteDatabase } from 'expo-sqlite';
import {
  CloudBackupSyncService,
  type CloudBackupSyncState,
  type CloudBackupSyncStatus,
  type CloudBackupToken,
} from './CloudBackupSyncService';
import { GoogleDriveStorageProvider } from './GoogleDriveStorageProvider';

export type GoogleDriveToken = CloudBackupToken;
export type GoogleDriveSyncState = CloudBackupSyncState;
export type GoogleDriveSyncStatus = CloudBackupSyncStatus;

export class GoogleDriveSyncService extends CloudBackupSyncService {
  constructor(db: SQLiteDatabase) {
    super(db, new GoogleDriveStorageProvider());
  }
}
