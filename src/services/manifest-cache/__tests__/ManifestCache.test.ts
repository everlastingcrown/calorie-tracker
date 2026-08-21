import { ManifestCache, type ManifestCacheStorage } from '@/services/manifest-cache/ManifestCache';

class MemoryStorage implements ManifestCacheStorage {
  values = new Map<string, string>();

  async read(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async write(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }
}

const valid = (value: unknown): { schemaVersion: 1; name: string } | null => {
  if (
    typeof value === 'object' &&
    value !== null &&
    'schemaVersion' in value &&
    value.schemaVersion === 1 &&
    'name' in value &&
    typeof value.name === 'string'
  ) {
    return value as { schemaVersion: 1; name: string };
  }
  return null;
};

describe('ManifestCache', () => {
  it('persists a cold fetch and serves repeated calls without more network work', async () => {
    const storage = new MemoryStorage();
    const fetchFresh = jest.fn().mockResolvedValue({ schemaVersion: 1, name: 'first' });
    const cache = new ManifestCache('test', 'https://example.com', valid, storage, 1000, () => 10);

    await expect(cache.fetch(fetchFresh)).resolves.toEqual({ schemaVersion: 1, name: 'first' });
    await expect(cache.fetch(fetchFresh)).resolves.toEqual({ schemaVersion: 1, name: 'first' });

    expect(fetchFresh).toHaveBeenCalledTimes(1);
    expect(storage.values.get('test')).toContain('"cachedAt":10');
  });

  it('returns stale data immediately and publishes a successful background refresh', async () => {
    const storage = new MemoryStorage();
    storage.values.set(
      'test',
      JSON.stringify({
        cachedAt: 10,
        source: 'https://example.com',
        payload: { schemaVersion: 1, name: 'cached' },
      })
    );
    let resolveRefresh!: (value: { schemaVersion: 1; name: string }) => void;
    const fetchFresh = jest.fn(
      () =>
        new Promise<{ schemaVersion: 1; name: string }>((resolve) => {
          resolveRefresh = resolve;
        })
    );
    const onBackgroundRefresh = jest.fn();
    const cache = new ManifestCache(
      'test',
      'https://example.com',
      valid,
      storage,
      1000,
      () => 2000
    );

    await expect(cache.fetch(fetchFresh, { onBackgroundRefresh })).resolves.toEqual({
      schemaVersion: 1,
      name: 'cached',
    });
    expect(onBackgroundRefresh).not.toHaveBeenCalled();

    resolveRefresh({ schemaVersion: 1, name: 'fresh' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(onBackgroundRefresh).toHaveBeenCalledWith({ schemaVersion: 1, name: 'fresh' });
  });

  it('keeps stale data available when a background refresh fails', async () => {
    const storage = new MemoryStorage();
    storage.values.set(
      'test',
      JSON.stringify({
        cachedAt: 0,
        source: 'https://example.com',
        payload: { schemaVersion: 1, name: 'offline copy' },
      })
    );
    const fetchFresh = jest.fn().mockRejectedValue(new Error('offline'));
    const cache = new ManifestCache(
      'test',
      'https://example.com',
      valid,
      storage,
      1000,
      () => 2000
    );

    await expect(cache.fetch(fetchFresh)).resolves.toEqual({
      schemaVersion: 1,
      name: 'offline copy',
    });
  });

  it('bypasses a fresh cache when refresh is forced', async () => {
    const storage = new MemoryStorage();
    storage.values.set(
      'test',
      JSON.stringify({
        cachedAt: 100,
        source: 'https://example.com',
        payload: { schemaVersion: 1, name: 'cached' },
      })
    );
    const fetchFresh = jest.fn().mockResolvedValue({ schemaVersion: 1, name: 'forced' });
    const cache = new ManifestCache('test', 'https://example.com', valid, storage, 1000, () => 200);

    await expect(cache.fetch(fetchFresh, { forceRefresh: true })).resolves.toEqual({
      schemaVersion: 1,
      name: 'forced',
    });
    expect(fetchFresh).toHaveBeenCalledTimes(1);
  });

  it('ignores cached payloads from an older schema or a different source', async () => {
    const storage = new MemoryStorage();
    const fetchFresh = jest.fn().mockResolvedValue({ schemaVersion: 1, name: 'compatible' });
    const cache = new ManifestCache('test', 'https://example.com', valid, storage, 1000, () => 200);

    storage.values.set(
      'test',
      JSON.stringify({
        cachedAt: 100,
        source: 'https://example.com',
        payload: { schemaVersion: 0, name: 'old' },
      })
    );
    await expect(cache.fetch(fetchFresh)).resolves.toEqual({
      schemaVersion: 1,
      name: 'compatible',
    });

    storage.values.set(
      'test',
      JSON.stringify({
        cachedAt: 100,
        source: 'https://other.example.com',
        payload: { schemaVersion: 1, name: 'wrong source' },
      })
    );
    await cache.fetch(fetchFresh, { forceRefresh: false });
    expect(fetchFresh).toHaveBeenCalledTimes(2);
  });

  it('coalesces concurrent cold fetches into one request', async () => {
    const storage = new MemoryStorage();
    const fetchFresh = jest.fn().mockResolvedValue({ schemaVersion: 1, name: 'shared' });
    const cache = new ManifestCache('test', 'https://example.com', valid, storage);

    await expect(Promise.all([cache.fetch(fetchFresh), cache.fetch(fetchFresh)])).resolves.toEqual([
      { schemaVersion: 1, name: 'shared' },
      { schemaVersion: 1, name: 'shared' },
    ]);
    expect(fetchFresh).toHaveBeenCalledTimes(1);
  });
});
