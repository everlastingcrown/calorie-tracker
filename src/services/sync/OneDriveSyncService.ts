import type { FoodReferenceReview } from '@/services/import/ImportService';
import type { SQLiteDatabase } from 'expo-sqlite';
import {
  CloudBackupSyncService,
  type CloudBackupSyncState,
  type CloudBackupSyncStatus,
  type CloudBackupToken,
} from './CloudBackupSyncService';
import { OneDriveStorageProvider } from './OneDriveStorageProvider';

export type OneDriveToken = CloudBackupToken;
export type OneDriveSyncState = CloudBackupSyncState;
export type OneDriveSyncStatus = CloudBackupSyncStatus;

export class OneDriveSyncService extends CloudBackupSyncService {
  constructor(db: SQLiteDatabase, reviewFoodReferences?: FoodReferenceReview) {
    super(db, new OneDriveStorageProvider(), reviewFoodReferences);
  }
}
