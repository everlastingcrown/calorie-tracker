import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import { CURRENT_SCHEMA_VERSION } from '@/db/schema';
import type {
  ConflictResolution,
  RemoteSyncChange,
  SyncChange,
  SyncOperation,
  SyncQueueItem,
  SyncQueueStatus,
  SyncRecordChange,
} from './types';

interface SyncChangeRow {
  id: string;
  entity_type: string;
  entity_id: string;
  operation: SyncOperation;
  payload: string;
  changed_at: string;
  synced_at: string | null;
}

interface SyncQueueRow extends SyncChangeRow {
  queue_id: string;
  provider_id: string;
  status: SyncQueueStatus;
  attempts: number;
  last_error: string | null;
  next_attempt_at: string | null;
}

export interface RecordLocalChangeInput extends SyncRecordChange {
  providerIds: string[];
}

export interface RecordConflictInput {
  providerId: string;
  localChange: SyncChange | null;
  remoteChange: RemoteSyncChange;
  resolution: ConflictResolution;
  createdAt: string;
}

type IdGenerator = () => string;

const defaultIdGenerator: IdGenerator = () =>
  `sync-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

export class DeprecatedSyncSchemaError extends Error {
  constructor(
    readonly providerId: string,
    readonly storedVersion: number
  ) {
    super(
      `Sync data for ${providerId} uses deprecated schema version ${storedVersion}. Start fresh by clearing this provider's sync data before syncing again.`
    );
    this.name = 'DeprecatedSyncSchemaError';
  }
}

function rowToChange(row: SyncChangeRow): SyncChange {
  return {
    id: row.id,
    entityType: row.entity_type,
    entityId: row.entity_id,
    operation: row.operation,
    payload: JSON.parse(row.payload) as Record<string, unknown> | null,
    changedAt: row.changed_at,
    syncedAt: row.synced_at,
  };
}

function rowToQueueItem(row: SyncQueueRow): SyncQueueItem {
  return {
    ...rowToChange(row),
    queueId: row.queue_id,
    providerId: row.provider_id,
    status: row.status,
    attempts: row.attempts,
    lastError: row.last_error,
    nextAttemptAt: row.next_attempt_at,
  };
}

export class SyncRepository {
  constructor(
    private db: SQLiteDatabase,
    private generateId: IdGenerator = defaultIdGenerator
  ) {}

  assertCurrentSchema(providerId: string): void {
    const metadata = this.db.getFirstSync<{ schema_version: number }>(
      'SELECT schema_version FROM sync_metadata WHERE provider_id = ?',
      [providerId]
    );
    if (metadata && metadata.schema_version !== CURRENT_SCHEMA_VERSION) {
      throw new DeprecatedSyncSchemaError(providerId, metadata.schema_version);
    }
  }

  recordLocalChange(input: RecordLocalChangeInput): SyncChange {
    return withDatabaseErrorHandling('record sync change', () => {
      const changeId = this.generateId();
      const now = input.changedAt;

      this.db.runSync(
        `INSERT INTO sync_changes
        (id, entity_type, entity_id, operation, payload, changed_at, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, NULL)`,
        [
          changeId,
          input.entityType,
          input.entityId,
          input.operation,
          JSON.stringify(input.payload),
          input.changedAt,
        ]
      );

      for (const providerId of input.providerIds) {
        this.db.runSync(
          `INSERT INTO sync_queue
          (id, change_id, provider_id, status, attempts, last_error, next_attempt_at, created_at, updated_at)
         VALUES (?, ?, ?, 'pending', 0, NULL, ?, ?, ?)`,
          [this.generateId(), changeId, providerId, now, now, now]
        );
      }

      return {
        id: changeId,
        entityType: input.entityType,
        entityId: input.entityId,
        operation: input.operation,
        payload: input.payload,
        changedAt: input.changedAt,
        syncedAt: null,
      };
    });
  }

  getCursor(providerId: string): string | null {
    return withDatabaseErrorHandling('load sync cursor', () => {
      const row = this.db.getFirstSync<{ cursor: string | null }>(
        'SELECT cursor FROM sync_metadata WHERE provider_id = ?',
        [providerId]
      );
      return row?.cursor ?? null;
    });
  }

  setCursor(providerId: string, cursor: string | null, syncedAt: string): void {
    withDatabaseErrorHandling('save sync cursor', () => {
      this.db.runSync(
        `INSERT INTO sync_metadata (provider_id, cursor, last_synced_at, schema_version)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(provider_id) DO UPDATE SET
        cursor = excluded.cursor,
        last_synced_at = excluded.last_synced_at`,
        [providerId, cursor, syncedAt, CURRENT_SCHEMA_VERSION]
      );
    });
  }

  getDueQueueItems(providerId: string, now: string, limit: number): SyncQueueItem[] {
    return withDatabaseErrorHandling('load sync queue', () => {
      const rows = this.db.getAllSync<SyncQueueRow>(
        `SELECT
        q.id as queue_id,
        q.provider_id,
        q.status,
        q.attempts,
        q.last_error,
        q.next_attempt_at,
        c.id,
        c.entity_type,
        c.entity_id,
        c.operation,
        c.payload,
        c.changed_at,
        c.synced_at
       FROM sync_queue q
       INNER JOIN sync_changes c ON c.id = q.change_id
       WHERE q.provider_id = ?
        AND q.status IN ('pending', 'failed')
        AND q.next_attempt_at IS NOT NULL
        AND q.next_attempt_at <= ?
       ORDER BY q.created_at ASC
       LIMIT ?`,
        [providerId, now, limit]
      );
      return rows.map(rowToQueueItem);
    });
  }

  recoverStaleInFlightQueueItems(providerId: string, staleBefore: string, updatedAt: string): void {
    withDatabaseErrorHandling('recover stale sync queue items', () => {
      this.db.runSync(
        `UPDATE sync_queue
       SET status = 'failed',
        last_error = 'Sync interrupted before completion',
        next_attempt_at = ?,
        updated_at = ?
       WHERE provider_id = ?
        AND status = 'in_flight'
        AND updated_at <= ?`,
        [updatedAt, updatedAt, providerId, staleBefore]
      );
    });
  }

  markQueueInFlight(queueId: string, updatedAt: string): void {
    withDatabaseErrorHandling('update sync queue', () => {
      this.db.runSync(
        `UPDATE sync_queue
       SET status = 'in_flight', updated_at = ?
       WHERE id = ?`,
        [updatedAt, queueId]
      );
    });
  }

  markQueueCompleted(queueId: string, changeId: string, syncedAt: string): void {
    withDatabaseErrorHandling('complete sync queue item', () => {
      this.db.runSync(
        `UPDATE sync_queue
       SET status = 'completed', last_error = NULL, next_attempt_at = NULL, updated_at = ?
       WHERE id = ?`,
        [syncedAt, queueId]
      );
      this.db.runSync(
        `UPDATE sync_changes
       SET synced_at = ?
       WHERE id = ?
        AND NOT EXISTS (
          SELECT 1
          FROM sync_queue
          WHERE change_id = ?
           AND status != 'completed'
        )`,
        [syncedAt, changeId, changeId]
      );
    });
  }

  markChangeCompleted(changeId: string, syncedAt: string): void {
    withDatabaseErrorHandling('complete sync change', () => {
      this.db.runSync(
        `UPDATE sync_queue
       SET status = 'completed', last_error = NULL, next_attempt_at = NULL, updated_at = ?
       WHERE change_id = ?`,
        [syncedAt, changeId]
      );
      this.db.runSync(
        `UPDATE sync_changes
       SET synced_at = ?
       WHERE id = ?`,
        [syncedAt, changeId]
      );
    });
  }

  markQueueFailed(
    queueId: string,
    error: string,
    attempts: number,
    nextAttemptAt: string | null,
    updatedAt: string
  ): void {
    withDatabaseErrorHandling('mark sync queue failed', () => {
      this.db.runSync(
        `UPDATE sync_queue
       SET status = 'failed',
        attempts = ?,
        last_error = ?,
        next_attempt_at = ?,
        updated_at = ?
       WHERE id = ?`,
        [attempts, error, nextAttemptAt, updatedAt, queueId]
      );
    });
  }

  findUnsyncedLocalChange(entityType: string, entityId: string): SyncChange | null {
    return withDatabaseErrorHandling('load unsynced change', () => {
      const row = this.db.getFirstSync<SyncChangeRow>(
        `SELECT *
       FROM sync_changes
       WHERE entity_type = ?
        AND entity_id = ?
        AND synced_at IS NULL
       ORDER BY changed_at DESC
       LIMIT 1`,
        [entityType, entityId]
      );
      return row ? rowToChange(row) : null;
    });
  }

  recordConflict(input: RecordConflictInput): void {
    withDatabaseErrorHandling('record sync conflict', () => {
      this.db.runSync(
        `INSERT INTO sync_conflicts
        (id, provider_id, entity_type, entity_id, local_change_id, remote_payload,
         local_changed_at, remote_changed_at, resolution, resolved_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          this.generateId(),
          input.providerId,
          input.remoteChange.entityType,
          input.remoteChange.entityId,
          input.localChange?.id ?? null,
          JSON.stringify(input.remoteChange.payload),
          input.localChange?.changedAt ?? null,
          input.remoteChange.changedAt,
          input.resolution,
          input.resolution === 'manual' ? null : input.createdAt,
          input.createdAt,
        ]
      );
    });
  }
}
