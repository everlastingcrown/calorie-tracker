import { SyncEngine } from '../SyncEngine';
import type { SyncRepository } from '../SyncRepository';
import type {
  RemoteChangeApplier,
  SyncChange,
  SyncProvider,
  SyncQueueItem,
  SyncResult,
} from '../types';

const fixedNow = new Date('2026-05-20T10:00:00.000Z');

function makeChange(overrides: Partial<SyncQueueItem> = {}): SyncQueueItem {
  return {
    id: 'change-1',
    queueId: 'queue-1',
    providerId: 'drive',
    entityType: 'diary_entries',
    entityId: 'entry-1',
    operation: 'update',
    payload: { quantityG: 200 },
    changedAt: '2026-05-20T09:00:00.000Z',
    syncedAt: null,
    status: 'pending',
    attempts: 0,
    lastError: null,
    nextAttemptAt: '2026-05-20T10:00:00.000Z',
    ...overrides,
  };
}

function makeRepository(overrides: Partial<jest.Mocked<SyncRepository>> = {}) {
  return {
    assertCurrentSchema: jest.fn(),
    getDueQueueItems: jest.fn().mockReturnValue([]),
    recoverStaleInFlightQueueItems: jest.fn(),
    markQueueInFlight: jest.fn(),
    markQueueCompleted: jest.fn(),
    markChangeCompleted: jest.fn(),
    markQueueFailed: jest.fn(),
    getCursor: jest.fn().mockReturnValue(null),
    setCursor: jest.fn(),
    findUnsyncedLocalChange: jest.fn().mockReturnValue(null),
    recordConflict: jest.fn(),
    ...overrides,
  } as unknown as jest.Mocked<SyncRepository>;
}

function makeProvider(overrides: Partial<jest.Mocked<SyncProvider>> = {}) {
  return {
    id: 'drive',
    pushChanges: jest.fn().mockResolvedValue(undefined),
    pullChanges: jest.fn().mockResolvedValue({ cursor: 'cursor-2', changes: [] }),
    ...overrides,
  } as jest.Mocked<SyncProvider>;
}

function makeApplier(overrides: Partial<jest.Mocked<RemoteChangeApplier>> = {}) {
  return {
    applyRemoteChange: jest.fn(),
    ...overrides,
  } as jest.Mocked<RemoteChangeApplier>;
}

describe('SyncEngine', () => {
  it('rejects a deprecated provider schema before replaying any changes', async () => {
    const repository = makeRepository({
      assertCurrentSchema: jest.fn((_providerId: string): void => {
        throw new Error('deprecated sync schema; start fresh');
      }),
    } as Partial<jest.Mocked<SyncRepository>>);
    const provider = makeProvider();

    await expect(new SyncEngine(repository, provider, makeApplier()).syncOnce()).rejects.toThrow(
      /deprecated.*start fresh/i
    );
    expect(provider.pushChanges).not.toHaveBeenCalled();
    expect(provider.pullChanges).not.toHaveBeenCalled();
  });

  it('recovers stale in-flight queue items before loading due work', async () => {
    const repository = makeRepository();
    const provider = makeProvider();

    await new SyncEngine(repository, provider, makeApplier(), {
      clock: () => fixedNow,
      inFlightTimeoutMs: 10 * 60_000,
    }).syncOnce();

    expect(repository.recoverStaleInFlightQueueItems).toHaveBeenCalledWith(
      'drive',
      '2026-05-20T09:50:00.000Z',
      fixedNow.toISOString()
    );
    expect(repository.recoverStaleInFlightQueueItems.mock.invocationCallOrder[0]).toBeLessThan(
      repository.getDueQueueItems.mock.invocationCallOrder[0]
    );
  });

  it('pushes due queue items and updates the provider cursor', async () => {
    const item = makeChange();
    const repository = makeRepository({
      getDueQueueItems: jest.fn().mockReturnValue([item]),
    } as Partial<jest.Mocked<SyncRepository>>);
    const provider = makeProvider();
    const applier = makeApplier();

    const result = await new SyncEngine(repository, provider, applier, {
      clock: () => fixedNow,
    }).syncOnce();

    expect(provider.pushChanges).toHaveBeenCalledWith([item]);
    expect(repository.markQueueCompleted).toHaveBeenCalledWith(
      'queue-1',
      'change-1',
      fixedNow.toISOString()
    );
    expect(repository.setCursor).toHaveBeenCalledWith('drive', 'cursor-2', fixedNow.toISOString());
    expect(result).toEqual<SyncResult>({ pushed: 1, pulled: 0, conflicts: 0, failed: 0 });
  });

  it('records retry state when a push fails', async () => {
    const item = makeChange({ attempts: 1 });
    const repository = makeRepository({
      getDueQueueItems: jest.fn().mockReturnValue([item]),
    } as Partial<jest.Mocked<SyncRepository>>);
    const provider = makeProvider({
      pushChanges: jest.fn().mockRejectedValue(new Error('offline')),
    });

    const result = await new SyncEngine(repository, provider, makeApplier(), {
      clock: () => fixedNow,
      retryDelayMs: 1000,
      maxAttempts: 3,
    }).syncOnce();

    expect(repository.markQueueFailed).toHaveBeenCalledWith(
      'queue-1',
      'offline',
      2,
      '2026-05-20T10:00:02.000Z',
      fixedNow.toISOString()
    );
    expect(result.failed).toBe(1);
  });

  it('records conflicts and applies the remote change when it wins last-write-wins', async () => {
    const localChange: SyncChange = {
      id: 'local-change',
      entityType: 'foods',
      entityId: 'food-1',
      operation: 'update',
      payload: { name: 'Old name' },
      changedAt: '2026-05-20T09:00:00.000Z',
      syncedAt: null,
    };
    const remoteChange = {
      entityType: 'foods',
      entityId: 'food-1',
      operation: 'update' as const,
      payload: { name: 'New name' },
      changedAt: '2026-05-20T09:30:00.000Z',
    };
    const repository = makeRepository({
      findUnsyncedLocalChange: jest.fn().mockReturnValue(localChange),
    } as Partial<jest.Mocked<SyncRepository>>);
    const provider = makeProvider({
      pullChanges: jest.fn().mockResolvedValue({ cursor: 'cursor-3', changes: [remoteChange] }),
    });
    const applier = makeApplier();

    const result = await new SyncEngine(repository, provider, applier, {
      clock: () => fixedNow,
    }).syncOnce();

    expect(repository.recordConflict).toHaveBeenCalledWith({
      providerId: 'drive',
      localChange,
      remoteChange,
      resolution: 'remote_wins',
      createdAt: fixedNow.toISOString(),
    });
    expect(applier.applyRemoteChange).toHaveBeenCalledWith(remoteChange);
    expect(repository.markChangeCompleted).toHaveBeenCalledWith(
      'local-change',
      fixedNow.toISOString()
    );
    expect(result).toEqual<SyncResult>({ pushed: 0, pulled: 1, conflicts: 1, failed: 0 });
  });

  it('keeps the local change queued when it wins last-write-wins', async () => {
    const localChange: SyncChange = {
      id: 'local-change',
      entityType: 'foods',
      entityId: 'food-1',
      operation: 'update',
      payload: { name: 'Local name' },
      changedAt: '2026-05-20T09:45:00.000Z',
      syncedAt: null,
    };
    const remoteChange = {
      entityType: 'foods',
      entityId: 'food-1',
      operation: 'update' as const,
      payload: { name: 'Remote name' },
      changedAt: '2026-05-20T09:30:00.000Z',
    };
    const repository = makeRepository({
      findUnsyncedLocalChange: jest.fn().mockReturnValue(localChange),
    } as Partial<jest.Mocked<SyncRepository>>);
    const provider = makeProvider({
      pullChanges: jest.fn().mockResolvedValue({ cursor: 'cursor-3', changes: [remoteChange] }),
    });
    const applier = makeApplier();

    const result = await new SyncEngine(repository, provider, applier, {
      clock: () => fixedNow,
    }).syncOnce();

    expect(repository.recordConflict).toHaveBeenCalledWith(
      expect.objectContaining({ resolution: 'local_wins' })
    );
    expect(applier.applyRemoteChange).not.toHaveBeenCalled();
    expect(repository.markChangeCompleted).not.toHaveBeenCalled();
    expect(result).toEqual<SyncResult>({ pushed: 0, pulled: 0, conflicts: 1, failed: 0 });
  });

  it('compares just-pushed local changes against pulled remote changes for the same entity', async () => {
    const localChange = makeChange({
      id: 'local-change',
      entityType: 'foods',
      entityId: 'food-1',
      payload: { name: 'Local name' },
      changedAt: '2026-05-20T09:45:00.000Z',
    });
    const remoteChange = {
      entityType: 'foods',
      entityId: 'food-1',
      operation: 'update' as const,
      payload: { name: 'Remote name' },
      changedAt: '2026-05-20T09:30:00.000Z',
    };
    const repository = makeRepository({
      getDueQueueItems: jest.fn().mockReturnValue([localChange]),
      findUnsyncedLocalChange: jest.fn().mockReturnValue(null),
    } as Partial<jest.Mocked<SyncRepository>>);
    const provider = makeProvider({
      pullChanges: jest.fn().mockResolvedValue({ cursor: 'cursor-3', changes: [remoteChange] }),
    });
    const applier = makeApplier();

    const result = await new SyncEngine(repository, provider, applier, {
      clock: () => fixedNow,
    }).syncOnce();

    expect(repository.recordConflict).toHaveBeenCalledWith({
      providerId: 'drive',
      localChange,
      remoteChange,
      resolution: 'local_wins',
      createdAt: fixedNow.toISOString(),
    });
    expect(applier.applyRemoteChange).not.toHaveBeenCalled();
    expect(result).toEqual<SyncResult>({ pushed: 1, pulled: 0, conflicts: 1, failed: 0 });
  });
});
