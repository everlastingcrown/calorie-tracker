export type SyncOperation = 'create' | 'update' | 'delete';

export type SyncQueueStatus = 'pending' | 'in_flight' | 'completed' | 'failed';

export type ConflictResolution = 'local_wins' | 'remote_wins' | 'manual';

export interface SyncRecordChange {
  entityType: string;
  entityId: string;
  operation: SyncOperation;
  payload: Record<string, unknown> | null;
  changedAt: string;
}

export interface SyncChange extends SyncRecordChange {
  id: string;
  syncedAt: string | null;
}

export interface SyncQueueItem extends SyncChange {
  queueId: string;
  providerId: string;
  status: SyncQueueStatus;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: string | null;
}

export interface RemoteSyncChange extends SyncRecordChange {
  remoteId?: string;
}

export interface SyncPullResult {
  cursor: string | null;
  changes: RemoteSyncChange[];
}

export interface SyncProvider {
  id: string;
  pushChanges(changes: SyncChange[]): Promise<void>;
  pullChanges(cursor: string | null): Promise<SyncPullResult>;
}

export interface RemoteChangeApplier {
  applyRemoteChange(change: RemoteSyncChange): Promise<void> | void;
}

export interface SyncResult {
  pushed: number;
  pulled: number;
  conflicts: number;
  failed: number;
}
