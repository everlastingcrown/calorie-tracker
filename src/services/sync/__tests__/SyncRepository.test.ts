import type { SQLiteDatabase } from 'expo-sqlite';
import { CURRENT_SCHEMA_VERSION } from '@/db/schema';
import { DeprecatedSyncSchemaError, SyncRepository } from '../SyncRepository';

const mockDb = {
  getFirstSync: jest.fn(),
  getAllSync: jest.fn(),
  runSync: jest.fn(),
} as unknown as SQLiteDatabase;

describe('SyncRepository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (mockDb.getFirstSync as jest.Mock).mockReturnValue(null);
  });

  it('accepts a new provider or the current consolidated sync schema', () => {
    const repo = new SyncRepository(mockDb);
    expect(() => repo.assertCurrentSchema('google-drive')).not.toThrow();

    (mockDb.getFirstSync as jest.Mock).mockReturnValue({
      schema_version: CURRENT_SCHEMA_VERSION,
    });
    expect(() => repo.assertCurrentSchema('google-drive')).not.toThrow();
  });

  it('requires a clean slate for deprecated provider metadata', () => {
    (mockDb.getFirstSync as jest.Mock).mockReturnValue({
      schema_version: CURRENT_SCHEMA_VERSION - 1,
    });
    const repo = new SyncRepository(mockDb);

    expect(() => repo.assertCurrentSchema('google-drive')).toThrow(DeprecatedSyncSchemaError);
    expect(() => repo.assertCurrentSchema('google-drive')).toThrow(/start fresh/i);
  });

  it('writes the consolidated schema version for provider metadata', () => {
    const repo = new SyncRepository(mockDb);

    repo.setCursor('google-drive', 'cursor-1', '2026-05-20T10:00:00.000Z');

    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('schema_version'), [
      'google-drive',
      'cursor-1',
      '2026-05-20T10:00:00.000Z',
      CURRENT_SCHEMA_VERSION,
    ]);
  });

  it('records a local change and queues it for each provider', () => {
    const ids = ['change-1', 'queue-1', 'queue-2'];
    const repo = new SyncRepository(mockDb, () => ids.shift() ?? 'fallback-id');

    const change = repo.recordLocalChange({
      entityType: 'diary_entries',
      entityId: 'entry-1',
      operation: 'create',
      payload: { id: 'entry-1' },
      changedAt: '2026-05-20T10:00:00.000Z',
      providerIds: ['google-drive', 'one-drive'],
    });

    expect(change.id).toBe('change-1');
    expect(mockDb.runSync).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('INSERT INTO sync_changes'),
      [
        'change-1',
        'diary_entries',
        'entry-1',
        'create',
        JSON.stringify({ id: 'entry-1' }),
        '2026-05-20T10:00:00.000Z',
      ]
    );
    expect(mockDb.runSync).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO sync_queue'),
      [
        'queue-1',
        'change-1',
        'google-drive',
        '2026-05-20T10:00:00.000Z',
        '2026-05-20T10:00:00.000Z',
        '2026-05-20T10:00:00.000Z',
      ]
    );
    expect(mockDb.runSync).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining('INSERT INTO sync_queue'),
      [
        'queue-2',
        'change-1',
        'one-drive',
        '2026-05-20T10:00:00.000Z',
        '2026-05-20T10:00:00.000Z',
        '2026-05-20T10:00:00.000Z',
      ]
    );
  });

  it('maps due queue rows back to sync queue items', () => {
    (mockDb.getAllSync as jest.Mock).mockReturnValue([
      {
        queue_id: 'queue-1',
        provider_id: 'google-drive',
        status: 'failed',
        attempts: 1,
        last_error: 'timeout',
        next_attempt_at: '2026-05-20T10:00:00.000Z',
        id: 'change-1',
        entity_type: 'foods',
        entity_id: 'food-1',
        operation: 'update',
        payload: '{"name":"Apple"}',
        changed_at: '2026-05-20T09:00:00.000Z',
        synced_at: null,
      },
    ]);

    const repo = new SyncRepository(mockDb);
    const items = repo.getDueQueueItems('google-drive', '2026-05-20T10:00:00.000Z', 10);

    expect(items).toEqual([
      {
        id: 'change-1',
        queueId: 'queue-1',
        providerId: 'google-drive',
        entityType: 'foods',
        entityId: 'food-1',
        operation: 'update',
        payload: { name: 'Apple' },
        changedAt: '2026-05-20T09:00:00.000Z',
        syncedAt: null,
        status: 'failed',
        attempts: 1,
        lastError: 'timeout',
        nextAttemptAt: '2026-05-20T10:00:00.000Z',
      },
    ]);
  });

  it('recovers stale in-flight queue rows for retry', () => {
    const repo = new SyncRepository(mockDb);

    repo.recoverStaleInFlightQueueItems(
      'google-drive',
      '2026-05-20T09:55:00.000Z',
      '2026-05-20T10:00:00.000Z'
    );

    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining("status = 'in_flight'"), [
      '2026-05-20T10:00:00.000Z',
      '2026-05-20T10:00:00.000Z',
      'google-drive',
      '2026-05-20T09:55:00.000Z',
    ]);
    expect(mockDb.runSync).toHaveBeenCalledWith(
      expect.stringContaining("SET status = 'failed'"),
      expect.any(Array)
    );
  });

  it('only marks a change synced when every provider queue item is completed', () => {
    const repo = new SyncRepository(mockDb);

    repo.markQueueCompleted('queue-1', 'change-1', '2026-05-20T10:05:00.000Z');

    expect(mockDb.runSync).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining("SET status = 'completed'"),
      ['2026-05-20T10:05:00.000Z', 'queue-1']
    );
    expect(mockDb.runSync).toHaveBeenNthCalledWith(2, expect.stringContaining('NOT EXISTS'), [
      '2026-05-20T10:05:00.000Z',
      'change-1',
      'change-1',
    ]);
  });

  it('marks every queue row completed when a local change is superseded', () => {
    const repo = new SyncRepository(mockDb);

    repo.markChangeCompleted('change-1', '2026-05-20T10:05:00.000Z');

    expect(mockDb.runSync).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('WHERE change_id = ?'),
      ['2026-05-20T10:05:00.000Z', 'change-1']
    );
    expect(mockDb.runSync).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('SET synced_at = ?'),
      ['2026-05-20T10:05:00.000Z', 'change-1']
    );
  });
});
