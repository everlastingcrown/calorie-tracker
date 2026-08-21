import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

export const DEFAULT_MANIFEST_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface ManifestCacheStorage {
  read(key: string): Promise<string | null>;
  write(key: string, value: string): Promise<void>;
}

export interface ManifestFetchOptions<Value> {
  forceRefresh?: boolean;
  onBackgroundRefresh?: (value: Value) => void;
}

interface CacheEnvelope {
  cachedAt: number;
  source: string;
  payload: unknown;
}

class DeviceManifestCacheStorage implements ManifestCacheStorage {
  async read(key: string): Promise<string | null> {
    try {
      if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
        return globalThis.localStorage?.getItem(`calorie-tracker:manifest-cache:${key}`) ?? null;
      }
      if (!FileSystem.documentDirectory) return null;
      return await FileSystem.readAsStringAsync(`${FileSystem.documentDirectory}${key}.json`);
    } catch {
      return null;
    }
  }

  async write(key: string, value: string): Promise<void> {
    try {
      if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
        globalThis.localStorage?.setItem(`calorie-tracker:manifest-cache:${key}`, value);
        return;
      }
      if (!FileSystem.documentDirectory) return;
      await FileSystem.writeAsStringAsync(`${FileSystem.documentDirectory}${key}.json`, value);
    } catch {
      // A cache write must never make otherwise valid manifest data unavailable.
    }
  }
}

export const deviceManifestCacheStorage: ManifestCacheStorage = new DeviceManifestCacheStorage();

export class ManifestCache<Value> {
  private refreshInFlight: Promise<Value> | null = null;

  constructor(
    private readonly key: string,
    private readonly source: string,
    private readonly validate: (value: unknown) => Value | null,
    private readonly storage: ManifestCacheStorage = deviceManifestCacheStorage,
    private readonly ttlMs: number = DEFAULT_MANIFEST_CACHE_TTL_MS,
    private readonly now: () => number = Date.now
  ) {}

  async fetch(
    fetchFresh: () => Promise<Value>,
    options: ManifestFetchOptions<Value> = {}
  ): Promise<Value> {
    const cached = await this.read();
    if (cached && !options.forceRefresh) {
      if (this.now() - cached.cachedAt >= this.ttlMs) {
        void this.refresh(fetchFresh)
          .then((value) => options.onBackgroundRefresh?.(value))
          .catch(() => undefined);
      }
      return cached.value;
    }
    return this.refresh(fetchFresh);
  }

  private async read(): Promise<{ cachedAt: number; value: Value } | null> {
    const raw = await this.storage.read(this.key);
    if (!raw) return null;
    try {
      const envelope = JSON.parse(raw) as Partial<CacheEnvelope>;
      if (
        envelope.source !== this.source ||
        typeof envelope.cachedAt !== 'number' ||
        !Number.isFinite(envelope.cachedAt)
      ) {
        return null;
      }
      const value = this.validate(envelope.payload);
      return value ? { cachedAt: envelope.cachedAt, value } : null;
    } catch {
      return null;
    }
  }

  private refresh(fetchFresh: () => Promise<Value>): Promise<Value> {
    if (this.refreshInFlight) return this.refreshInFlight;
    this.refreshInFlight = (async () => {
      const value = await fetchFresh();
      await this.storage
        .write(
          this.key,
          JSON.stringify({ cachedAt: this.now(), source: this.source, payload: value })
        )
        .catch(() => undefined);
      return value;
    })().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }
}
