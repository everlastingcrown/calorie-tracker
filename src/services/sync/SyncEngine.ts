import { SyncRepository } from './SyncRepository';
import type {
  ConflictResolution,
  RemoteChangeApplier,
  RemoteSyncChange,
  SyncChange,
  SyncProvider,
  SyncResult,
} from './types';

export interface SyncEngineOptions {
  batchSize?: number;
  maxAttempts?: number;
  retryDelayMs?: number;
  inFlightTimeoutMs?: number;
  clock?: () => Date;
}

const DEFAULT_BATCH_SIZE = 25;
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_RETRY_DELAY_MS = 30_000;
const DEFAULT_IN_FLIGHT_TIMEOUT_MS = 5 * 60_000;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function addMs(date: Date, ms: number): string {
  return new Date(date.getTime() + ms).toISOString();
}

function resolveLastWriteWins(
  localChange: SyncChange | null,
  remoteChange: RemoteSyncChange
): ConflictResolution {
  if (!localChange) return 'remote_wins';
  return remoteChange.changedAt > localChange.changedAt ? 'remote_wins' : 'local_wins';
}

function entityKey(entityType: string, entityId: string): string {
  return `${entityType}:${entityId}`;
}

export class SyncEngine {
  private batchSize: number;
  private maxAttempts: number;
  private retryDelayMs: number;
  private inFlightTimeoutMs: number;
  private clock: () => Date;

  constructor(
    private repository: SyncRepository,
    private provider: SyncProvider,
    private remoteApplier: RemoteChangeApplier,
    options: SyncEngineOptions = {}
  ) {
    this.batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
    this.maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
    this.retryDelayMs = options.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS;
    this.inFlightTimeoutMs = options.inFlightTimeoutMs ?? DEFAULT_IN_FLIGHT_TIMEOUT_MS;
    this.clock = options.clock ?? (() => new Date());
  }

  async syncOnce(): Promise<SyncResult> {
    this.repository.assertCurrentSchema(this.provider.id);
    const result: SyncResult = { pushed: 0, pulled: 0, conflicts: 0, failed: 0 };
    const now = this.clock();
    const nowIso = now.toISOString();
    const staleInFlightBefore = addMs(now, -this.inFlightTimeoutMs);
    this.repository.recoverStaleInFlightQueueItems(this.provider.id, staleInFlightBefore, nowIso);
    const dueItems = this.repository.getDueQueueItems(this.provider.id, nowIso, this.batchSize);
    const pushedChangesByEntity = new Map<string, SyncChange>();

    for (const item of dueItems) {
      this.repository.markQueueInFlight(item.queueId, nowIso);
      try {
        await this.provider.pushChanges([item]);
        pushedChangesByEntity.set(entityKey(item.entityType, item.entityId), item);
        this.repository.markQueueCompleted(item.queueId, item.id, this.clock().toISOString());
        result.pushed++;
      } catch (error) {
        const attempts = item.attempts + 1;
        const nextAttemptAt =
          attempts >= this.maxAttempts
            ? null
            : addMs(this.clock(), this.retryDelayMs * Math.pow(2, attempts - 1));
        this.repository.markQueueFailed(
          item.queueId,
          errorMessage(error),
          attempts,
          nextAttemptAt,
          this.clock().toISOString()
        );
        result.failed++;
      }
    }

    const cursor = this.repository.getCursor(this.provider.id);
    const pulled = await this.provider.pullChanges(cursor);

    for (const remoteChange of pulled.changes) {
      const localChange =
        this.repository.findUnsyncedLocalChange(remoteChange.entityType, remoteChange.entityId) ??
        pushedChangesByEntity.get(entityKey(remoteChange.entityType, remoteChange.entityId)) ??
        null;
      const resolution = resolveLastWriteWins(localChange, remoteChange);

      if (localChange) {
        this.repository.recordConflict({
          providerId: this.provider.id,
          localChange,
          remoteChange,
          resolution,
          createdAt: this.clock().toISOString(),
        });
        result.conflicts++;
      }

      if (resolution === 'remote_wins') {
        await this.remoteApplier.applyRemoteChange(remoteChange);
        if (localChange) {
          this.repository.markChangeCompleted(localChange.id, this.clock().toISOString());
        }
        result.pulled++;
      }
    }

    this.repository.setCursor(this.provider.id, pulled.cursor, this.clock().toISOString());
    return result;
  }
}
