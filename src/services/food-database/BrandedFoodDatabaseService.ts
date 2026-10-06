import { trackBrandedDatabaseInstall } from '@/stores/brandedDatabaseInstallStore';
import { z } from 'zod';
import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import * as FileSystem from 'expo-file-system/legacy';
import { BrandedFoodDatabaseRepository } from '@/db/repositories/BrandedFoodDatabaseRepository';
import { getDatabase } from '@/db/database';
import type { Food, InstalledFoodDatabase } from '@/types';
import {
  ManifestCache,
  type ManifestCacheStorage,
  type ManifestFetchOptions,
} from '@/services/manifest-cache/ManifestCache';
import {
  githubArtifactFetch,
  githubArtifactRequest,
  isGithubArtifactUrl,
} from '@/services/github/GithubArtifactThrottle';
import { GithubRateLimitError, githubRateLimitError } from '@/services/github/GithubRateLimit';
import { decompressFoodSeedText, type FoodSeedCompression } from '../food-seed/compression';
import { FOOD_SEED_VERSION_INDEX_URL } from '../food-seed/FoodSeedVersionService';
import { WebBrandedFoodDatabaseRepository } from './WebBrandedFoodDatabaseRepository';
import { countryNameForCode } from './supportedCountries';
import { matchesSha256 } from './nativeSha256';
import {
  canProcessDatabaseFileNative,
  decompressGzipFileNative,
  matchesSha256FileNative,
  streamFoodJsonFileNative,
} from './nativeGzip';
import { normalizeBrandedFood } from './brandedFoodNormalizer';
import {
  isInstallDiagnosticsEnabled,
  reportInstallDiagnostics,
  type BrandedFoodDatabaseDiagnosticReporter,
  type BrandedFoodDatabaseDiagnosticStage,
  type BrandedFoodDatabaseInstallDiagnostics,
  type BrandedFoodDatabaseStorageDiagnostics,
} from './installDiagnostics';

const GITHUB_RELEASES_URL =
  'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases?per_page=100';
// Download and expanded-payload limits protect different resources. Current gzip releases can
// expand by more than 13x (the US asset is about 533 MB), so they must not share one cap.
const DEFAULT_MAX_DOWNLOAD_BYTES = 300 * 1024 * 1024;
const DEFAULT_MAX_DECOMPRESSED_BYTES = 1024 * 1024 * 1024;
const FOOD_NORMALIZATION_CHUNK_SIZE = 2_000;
const MIN_DOWNLOAD_PROGRESS_BYTES = 256 * 1024;
const ESTIMATED_UNCOMPRESSED_BYTES_PER_FOOD = 1_200;
const ESTIMATED_DATABASE_BYTES_PER_FOOD = 2_048;
const ESTIMATED_GZIP_EXPANSION_RATIO = 16;
const MIN_STORAGE_SAFETY_BYTES = 16 * 1024 * 1024;
const ABANDONED_DOWNLOAD_PREFIX = 'branded-food-';

const manifestDatabaseSchema = z.object({
  id: z.string().min(1),
  countryCode: z.string().min(2),
  countryName: z.string().min(1),
  version: z.string().min(1),
  foodCount: z.number().int().nonnegative().optional(),
  url: z.string().url(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/i),
  sizeBytes: z.number().int().positive().nullable().optional(),
  source: z.string().min(1).default('Open Food Facts'),
  license: z.string().nullable().optional(),
  updatedAt: z.string().optional(),
  compression: z.enum(['gzip', 'none']).optional(),
  changelog: z.array(z.string().min(1)).optional(),
});

const manifestSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string(),
  databases: z.array(manifestDatabaseSchema),
});

const versionIndexSchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: z.string(),
  latestVerified: z.string().nullable(),
  versions: z.array(
    z.object({
      versionId: z.string().min(1),
      runAt: z.string(),
      verified: z.boolean(),
      releaseTag: z.string().min(1),
      assets: z.object({ manifest: z.string().url() }).passthrough().optional(),
    })
  ),
});

const githubReleaseSchema = z.object({
  tag_name: z.string().min(1),
  published_at: z.string().nullable().optional(),
  assets: z.array(
    z.object({
      name: z.string().min(1),
      size: z.number().int().positive(),
      digest: z.string().nullable().optional(),
      browser_download_url: z.string().url(),
    })
  ),
});

const githubReleasesSchema = z.array(githubReleaseSchema);
const releaseFoodCountsSchema = z.object({
  schemaVersion: z.literal(1),
  totals: z.object({
    brandedSeedCountsByCountry: z.record(z.string(), z.number().int().nonnegative()).optional(),
  }),
});

export type BrandedFoodDatabaseManifest = z.output<typeof manifestSchema>;
export type BrandedFoodDatabaseManifestItem = z.output<typeof manifestDatabaseSchema>;

export type BrandedFoodDatabaseProgressStage =
  | 'manifest'
  | 'downloading'
  | 'processing'
  | 'validating'
  | 'decompressing'
  | 'parsing'
  | 'installing'
  | 'finalizing'
  | 'optimizing'
  | 'cancelling'
  | 'complete';

export interface BrandedFoodDatabaseProgress {
  stage: BrandedFoodDatabaseProgressStage;
  receivedBytes?: number;
  totalBytes?: number | null;
  completedItems?: number;
  totalItems?: number;
}

export interface BrandedFoodDatabaseServiceOptions {
  manifestUrl?: string;
  maxDownloadBytes?: number;
  maxDecompressedBytes?: number;
  repository?: BrandedFoodDatabaseStorage;
  fetcher?: typeof fetch;
  clock?: () => Date;
  nowMs?: () => number;
  getAvailableStorageBytes?: () => number | null | Promise<number | null>;
  cacheStorage?: ManifestCacheStorage;
  cacheTtlMs?: number;
  cacheNow?: () => number;
}

export interface BrandedFoodDatabaseInstallOptions {
  signal?: AbortSignal;
  /** Runs after commit so diagnostics include the bounded UI/store refresh. */
  finalizeAfterCommit?: () => void | Promise<void>;
  onDiagnostics?: BrandedFoodDatabaseDiagnosticReporter;
}

export interface BrandedFoodDatabaseStorageInstallOptions {
  onDiagnostics?: (diagnostics: BrandedFoodDatabaseStorageDiagnostics) => void;
  nowMs?: () => number;
  totalItems?: number;
  onRowsProcessed?: (completedItems: number, totalItems?: number) => void;
  throwIfCancelled?: () => void;
  onCommitStarted?: () => void;
  onCommitCompleted?: () => void;
}

export interface BrandedFoodDatabaseStorage {
  findInstalled: () => InstalledFoodDatabase[];
  install: (
    database: InstalledFoodDatabase,
    foodChunks: AsyncIterable<readonly Food[]>,
    options?: BrandedFoodDatabaseStorageInstallOptions
  ) => void | Promise<void>;
  remove: (database: InstalledFoodDatabase) => void | Promise<void>;
  rollbackInstall?: (database: InstalledFoodDatabase) => void;
}

interface DownloadBytesResult {
  bytes?: Uint8Array;
  receivedBytes: number;
  expectedBytes: number | null;
  fileReadMs: number;
  fileUri?: string;
}

export class BrandedFoodDatabaseInstallCancelledError extends Error {
  constructor() {
    super('Database install cancelled.');
    this.name = 'BrandedFoodDatabaseInstallCancelledError';
  }
}

export class BrandedFoodDatabaseInsufficientStorageError extends Error {
  constructor(
    readonly requiredBytes: number,
    readonly availableBytes: number
  ) {
    super(
      `Not enough free storage on device: need ${formatStorageBytes(
        requiredBytes
      )}, have ${formatStorageBytes(availableBytes, 'down')}.`
    );
    this.name = 'BrandedFoodDatabaseInsufficientStorageError';
  }
}

export class BrandedFoodDatabaseBusyError extends Error {
  constructor() {
    super('Another branded database change is already in progress.');
    this.name = 'BrandedFoodDatabaseBusyError';
  }
}

export interface BrandedFoodDatabaseStorageRequirement {
  compressedAssetBytes: number;
  expectedDecompressedBytes: number;
  expectedDatabaseGrowthBytes: number;
  stagingDatabaseBytes: number;
  sqliteTransactionTemporaryBytes: number;
  safetyBytes: number;
  totalBytes: number;
}

let mutationInProgress = false;

function beginMutation(): () => void {
  if (mutationInProgress) throw new BrandedFoodDatabaseBusyError();
  mutationInProgress = true;
  return () => {
    mutationInProgress = false;
  };
}

function formatStorageBytes(bytes: number, rounding: 'up' | 'down' = 'up'): string {
  const megabytes = Math.max(0, bytes) / (1024 * 1024);
  return `${rounding === 'up' ? Math.ceil(megabytes) : Math.floor(megabytes)} MB`;
}

export function calculateBrandedFoodDatabaseStorageRequirement(
  item: Pick<BrandedFoodDatabaseManifestItem, 'compression' | 'foodCount' | 'sizeBytes' | 'url'>,
  maxDownloadBytes = DEFAULT_MAX_DOWNLOAD_BYTES,
  maxDecompressedBytes = DEFAULT_MAX_DECOMPRESSED_BYTES
): BrandedFoodDatabaseStorageRequirement {
  const compressedAssetBytes = item.sizeBytes ?? maxDownloadBytes;
  const expectedFromRows = (item.foodCount ?? 0) * ESTIMATED_UNCOMPRESSED_BYTES_PER_FOOD;
  const compression = item.compression ?? (/\.gz(?:$|[?#])/i.test(item.url) ? 'gzip' : 'none');
  const expectedDecompressedBytes =
    compression === 'none'
      ? compressedAssetBytes
      : Math.min(
          maxDecompressedBytes,
          Math.max(compressedAssetBytes * ESTIMATED_GZIP_EXPANSION_RATIO, expectedFromRows)
        );
  const expectedDatabaseGrowthBytes = Math.max(
    expectedDecompressedBytes,
    (item.foodCount ?? 0) * ESTIMATED_DATABASE_BYTES_PER_FOOD
  );
  const stagingDatabaseBytes = expectedDatabaseGrowthBytes;
  // SQLite may need close to the resulting database growth again for its rollback journal/WAL.
  const sqliteTransactionTemporaryBytes = expectedDatabaseGrowthBytes;
  const safetyBytes = MIN_STORAGE_SAFETY_BYTES;
  return {
    compressedAssetBytes,
    expectedDecompressedBytes,
    expectedDatabaseGrowthBytes,
    stagingDatabaseBytes,
    sqliteTransactionTemporaryBytes,
    safetyBytes,
    totalBytes:
      compressedAssetBytes +
      expectedDecompressedBytes +
      expectedDatabaseGrowthBytes +
      stagingDatabaseBytes +
      sqliteTransactionTemporaryBytes +
      safetyBytes,
  };
}

export async function cleanupAbandonedBrandedFoodDatabaseDownloads(): Promise<number> {
  if (Platform.OS === 'web' || !FileSystem.cacheDirectory) return 0;
  try {
    const names = await FileSystem.readDirectoryAsync(FileSystem.cacheDirectory);
    const abandoned = names.filter((name) => name.startsWith(ABANDONED_DOWNLOAD_PREFIX));
    await Promise.all(
      abandoned.map((name) =>
        FileSystem.deleteAsync(`${FileSystem.cacheDirectory}${name}`, { idempotent: true }).catch(
          () => undefined
        )
      )
    );
    return abandoned.length;
  } catch {
    // Cache cleanup is best effort and must never prevent app startup.
    return 0;
  }
}

export function isBrandedFoodDatabaseInstallCancelledError(error: unknown): boolean {
  return error instanceof BrandedFoodDatabaseInstallCancelledError;
}

function getManifestUrl(): string {
  if (typeof process !== 'undefined' && process.env.EXPO_PUBLIC_BRANDED_FOOD_DB_MANIFEST_URL) {
    return process.env.EXPO_PUBLIC_BRANDED_FOOD_DB_MANIFEST_URL;
  }
  return FOOD_SEED_VERSION_INDEX_URL;
}

function parseJson<Schema extends z.ZodTypeAny>(
  text: string,
  schema: Schema,
  label: string
): z.output<Schema> {
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    throw new Error(`${label} is invalid.`);
  }
}

function throwIfInstallCancelled(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new BrandedFoodDatabaseInstallCancelledError();
  }
}

function manifestFromGithubRelease(
  text: string,
  version?: { versionId: string; releaseTag: string; runAt: string },
  foodCountsByCountry: Readonly<Record<string, number>> = {}
): BrandedFoodDatabaseManifest {
  const release = parseJson(text, githubReleaseSchema, 'Branded food database release');
  if (version && release.tag_name !== version.releaseTag) {
    throw new Error('Branded food database release did not match its verified version.');
  }
  const databases = release.assets
    .map((asset): BrandedFoodDatabaseManifestItem | null => {
      const match = /^foods-([a-z]{2})\.branded\.json(\.gz)?$/i.exec(asset.name);
      const sha256 = asset.digest?.replace(/^sha256:/i, '');
      if (!match || !sha256 || !/^[a-f0-9]{64}$/i.test(sha256)) return null;

      const countryCode = match[1].toUpperCase();
      return {
        id: `off-${countryCode.toLowerCase()}`,
        countryCode,
        countryName: countryNameForCode(countryCode),
        version: version?.versionId ?? release.tag_name,
        ...(foodCountsByCountry[countryCode.toLowerCase()] !== undefined
          ? { foodCount: foodCountsByCountry[countryCode.toLowerCase()] }
          : {}),
        url: asset.browser_download_url,
        sha256,
        sizeBytes: asset.size,
        source: 'Open Food Facts',
        license: 'ODbL 1.0',
        updatedAt: version?.runAt ?? release.published_at ?? undefined,
        compression: match[2] ? 'gzip' : 'none',
      };
    })
    .filter((database): database is BrandedFoodDatabaseManifestItem => database !== null)
    .sort((a, b) => a.countryName.localeCompare(b.countryName));

  return {
    schemaVersion: 1,
    generatedAt: version?.runAt ?? release.published_at ?? new Date(0).toISOString(),
    databases,
  };
}

function releaseManifestUrl(text: string): string | undefined {
  const release = parseJson(text, githubReleaseSchema, 'Branded food database release');
  return release.assets.find((asset) => asset.name === 'foods.manifest.json')?.browser_download_url;
}

async function fetchReleaseFoodCounts(
  fetcher: typeof fetch,
  url: string | undefined
): Promise<Record<string, number>> {
  if (!url) return {};
  try {
    const response = await githubArtifactFetch(fetcher, url);
    if (!response.ok) {
      const rateLimit = githubRateLimitError(response.status, response.headers);
      if (rateLimit) throw rateLimit;
      return {};
    }
    const parsed = releaseFoodCountsSchema.safeParse(JSON.parse(await response.text()));
    return parsed.success ? (parsed.data.totals.brandedSeedCountsByCountry ?? {}) : {};
  } catch (error) {
    if (error instanceof GithubRateLimitError) throw error;
    // Counts are additive metadata. Legacy or malformed manifests remain installable with
    // indeterminate row progress and are still protected by payload validation.
    return {};
  }
}

async function fetchGithubReleases(
  fetcher: typeof fetch,
  releaseTags: readonly string[]
): Promise<Map<string, z.output<typeof githubReleaseSchema>>> {
  const expectedTags = new Set(releaseTags);
  const releasesByTag = new Map<string, z.output<typeof githubReleaseSchema>>();
  let url: string | null = GITHUB_RELEASES_URL;

  while (url && releasesByTag.size < expectedTags.size) {
    const response = await githubArtifactFetch(fetcher, url);
    if (!response.ok)
      throw (
        githubRateLimitError(response.status, response.headers) ??
        new Error('Could not load a verified branded food database release.')
      );
    const releases = githubReleasesSchema.parse(JSON.parse(await response.text()));
    for (const release of releases) {
      if (expectedTags.has(release.tag_name)) releasesByTag.set(release.tag_name, release);
    }

    const nextLink = response.headers
      .get('link')
      ?.split(',')
      .map((link) => link.trim().match(/^<([^>]+)>;\s*rel="next"$/)?.[1])
      .find((link): link is string => Boolean(link));
    url = nextLink ?? null;
  }

  if (releasesByTag.size !== expectedTags.size) {
    throw new Error('Could not load a verified branded food database release.');
  }
  return releasesByTag;
}

function extractRawFoods(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (
    payload !== null &&
    typeof payload === 'object' &&
    Array.isArray((payload as { foods?: unknown }).foods)
  ) {
    return (payload as { foods: unknown[] }).foods;
  }
  throw new Error('Branded food database is invalid.');
}

function waitForNextFrame(): Promise<void> {
  if (typeof requestAnimationFrame === 'function') {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function* normalizeFoodChunks(
  rawFoods: unknown[],
  item: BrandedFoodDatabaseManifestItem,
  onChunkNormalized?: (durationMs: number) => void,
  signal?: AbortSignal
): AsyncGenerator<readonly Food[]> {
  for (let index = 0; index < rawFoods.length; index += FOOD_NORMALIZATION_CHUNK_SIZE) {
    if (index > 0) {
      // Let React paint row progress between bounded chunks. Besides keeping large installs
      // responsive, this prevents the completed-download state from being replaced by the final
      // installed state before the UI has had a chance to render it.
      await waitForNextFrame();
    }
    throwIfInstallCancelled(signal);
    const startedAt = performance.now();
    const end = Math.min(index + FOOD_NORMALIZATION_CHUNK_SIZE, rawFoods.length);
    const chunk: Food[] = [];
    for (let foodIndex = index; foodIndex < end; foodIndex += 1) {
      try {
        chunk.push(normalizeBrandedFood(rawFoods[foodIndex], item));
      } catch {
        throw new Error('Branded food database is invalid.');
      } finally {
        // The parsed JSON array is the one unavoidable full representation with the current
        // payload contract. Drop each raw record as soon as its bounded normalized copy exists.
        rawFoods[foodIndex] = undefined;
      }
    }
    onChunkNormalized?.(performance.now() - startedAt);
    yield chunk;
  }
}

async function* normalizeStreamedFoodChunks(
  uri: string,
  item: BrandedFoodDatabaseManifestItem,
  onChunkNormalized: (durationMs: number, completedItems: number) => void,
  signal?: AbortSignal
): AsyncGenerator<readonly Food[]> {
  let chunk: Food[] = [];
  let completedItems = 0;
  let startedAt = performance.now();

  for await (const rawChunk of streamFoodJsonFileNative(
    uri,
    FOOD_NORMALIZATION_CHUNK_SIZE,
    signal
  )) {
    for (const rawFood of rawChunk) {
      throwIfInstallCancelled(signal);
      try {
        chunk.push(normalizeBrandedFood(rawFood, item));
      } catch {
        throw new Error('Branded food database is invalid.');
      }
      completedItems += 1;
    }
    if (chunk.length < FOOD_NORMALIZATION_CHUNK_SIZE) continue;

    onChunkNormalized(performance.now() - startedAt, completedItems);
    yield chunk;
    chunk = [];
    await waitForNextFrame();
    startedAt = performance.now();
  }

  if (chunk.length > 0) {
    onChunkNormalized(performance.now() - startedAt, completedItems);
    yield chunk;
  }
  if (item.foodCount !== undefined && completedItems !== item.foodCount) {
    throw new Error('Downloaded database food count did not match its manifest.');
  }
}

function concatenateBytes(chunks: Uint8Array[], byteLength: number): Uint8Array {
  const result = new Uint8Array(byteLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

async function readResponseBytes(
  response: Response,
  expectedBytes: number | null,
  onDownloadProgress: (receivedBytes: number, totalBytes: number | null) => void,
  signal?: AbortSignal
): Promise<DownloadBytesResult> {
  if (!response.body) {
    throwIfInstallCancelled(signal);
    const bytes =
      typeof response.arrayBuffer === 'function'
        ? new Uint8Array(await response.arrayBuffer())
        : new TextEncoder().encode(await response.text());
    throwIfInstallCancelled(signal);
    const receivedBytes = bytes.byteLength;
    onDownloadProgress(receivedBytes, expectedBytes);
    return { bytes, receivedBytes, expectedBytes, fileReadMs: 0 };
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let receivedBytes = 0;

  while (true) {
    throwIfInstallCancelled(signal);
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    receivedBytes += value.byteLength;
    onDownloadProgress(receivedBytes, expectedBytes);
    chunks.push(value);
  }

  throwIfInstallCancelled(signal);
  return {
    bytes: concatenateBytes(chunks, receivedBytes),
    receivedBytes,
    expectedBytes,
    fileReadMs: 0,
  };
}

async function downloadBytesWithFetch(
  fetcher: typeof fetch,
  url: string,
  manifestSizeBytes: number | null,
  onDownloadProgress: (receivedBytes: number, totalBytes: number | null) => void,
  signal?: AbortSignal
): Promise<DownloadBytesResult> {
  throwIfInstallCancelled(signal);
  const response = await fetcher(url, { signal });
  if (!response.ok)
    throw githubRateLimitError(response.status, response.headers) ?? new Error('download failed');

  const contentLength = Number(response.headers.get('content-length'));
  const expectedBytes =
    Number.isFinite(contentLength) && contentLength > 0 ? contentLength : manifestSizeBytes;

  return readResponseBytes(response, expectedBytes ?? null, onDownloadProgress, signal);
}

function downloadBytesWithXmlHttpRequest(
  url: string,
  manifestSizeBytes: number | null,
  onDownloadProgress: (receivedBytes: number, totalBytes: number | null) => void,
  signal?: AbortSignal
): Promise<DownloadBytesResult> {
  return new Promise((resolve, reject) => {
    throwIfInstallCancelled(signal);
    const xhr = new XMLHttpRequest();
    let lastLoadedBytes = 0;
    let lastTotalBytes: number | null = manifestSizeBytes;
    const cancel = () => {
      xhr.abort();
      reject(new BrandedFoodDatabaseInstallCancelledError());
    };

    xhr.open('GET', url);
    xhr.responseType = 'arraybuffer';
    signal?.addEventListener('abort', cancel, { once: true });
    xhr.onprogress = (event) => {
      lastLoadedBytes = event.loaded;
      lastTotalBytes = event.lengthComputable && event.total > 0 ? event.total : manifestSizeBytes;
      onDownloadProgress(lastLoadedBytes, lastTotalBytes);
    };
    xhr.onload = () => {
      signal?.removeEventListener('abort', cancel);
      if (signal?.aborted) {
        reject(new BrandedFoodDatabaseInstallCancelledError());
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(
          githubRateLimitError(xhr.status, { get: (name) => xhr.getResponseHeader(name) }) ??
            new Error('download failed')
        );
        return;
      }

      const contentLength = Number(xhr.getResponseHeader('content-length'));
      const expectedBytes =
        Number.isFinite(contentLength) && contentLength > 0 ? contentLength : lastTotalBytes;
      const bytes =
        xhr.response instanceof ArrayBuffer
          ? new Uint8Array(xhr.response)
          : new TextEncoder().encode(xhr.responseText ?? '');
      const receivedBytes = bytes.byteLength;
      if (receivedBytes !== lastLoadedBytes) {
        onDownloadProgress(receivedBytes, expectedBytes ?? null);
      }
      resolve({ bytes, receivedBytes, expectedBytes: expectedBytes ?? null, fileReadMs: 0 });
    };
    xhr.onerror = () => {
      signal?.removeEventListener('abort', cancel);
      reject(new Error('download failed'));
    };
    xhr.ontimeout = () => {
      signal?.removeEventListener('abort', cancel);
      reject(new Error('download failed'));
    };
    xhr.onabort = () => {
      signal?.removeEventListener('abort', cancel);
      reject(
        signal?.aborted
          ? new BrandedFoodDatabaseInstallCancelledError()
          : new Error('download failed')
      );
    };
    xhr.send();
  });
}

async function downloadBytesWithFileSystem(
  url: string,
  manifestSizeBytes: number | null,
  onDownloadProgress: (receivedBytes: number, totalBytes: number | null) => void,
  onDownloadComplete: () => void,
  signal?: AbortSignal
): Promise<DownloadBytesResult> {
  if (!FileSystem.cacheDirectory) throw new Error('download failed');
  throwIfInstallCancelled(signal);

  const fileUri = `${FileSystem.cacheDirectory}${ABANDONED_DOWNLOAD_PREFIX}${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}.json.gz`;
  let expectedBytes = manifestSizeBytes;

  try {
    const download = FileSystem.createDownloadResumable(
      url,
      fileUri,
      Platform.OS === 'ios' ? { sessionType: FileSystem.FileSystemSessionType.FOREGROUND } : {},
      ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
        expectedBytes =
          totalBytesExpectedToWrite > 0 ? totalBytesExpectedToWrite : manifestSizeBytes;
        onDownloadProgress(totalBytesWritten, expectedBytes);
      }
    );
    const cancel = () => {
      void download.cancelAsync?.().catch(() => undefined);
    };
    signal?.addEventListener('abort', cancel, { once: true });
    const result = await download.downloadAsync();
    signal?.removeEventListener('abort', cancel);
    throwIfInstallCancelled(signal);
    if (!result || result.status < 200 || result.status >= 300) {
      throw (
        (result && githubRateLimitError(result.status, result.headers)) ??
        new Error('download failed')
      );
    }

    // The native download is complete, but copying the file into JS and decoding its base64
    // representation can take a while for large datasets. Report that work separately instead of
    // leaving the UI at "Downloading... 100%".
    onDownloadComplete();
    await waitForNextFrame();
    throwIfInstallCancelled(signal);

    const contentLength = Number(
      result.headers['content-length'] ?? result.headers['Content-Length']
    );
    if (Number.isFinite(contentLength) && contentLength > 0) {
      expectedBytes = contentLength;
    }

    // Keep native downloads on disk. Hashing, decompression, and JSON parsing all consume this file
    // incrementally so even datasets larger than Android's heap growth limit never cross the bridge
    // as one allocation.
    const receivedBytes = new File(result.uri).size;
    onDownloadProgress(receivedBytes, expectedBytes ?? receivedBytes);
    return { receivedBytes, expectedBytes: expectedBytes ?? null, fileReadMs: 0, fileUri };
  } catch (error) {
    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => undefined);
    throwIfInstallCancelled(signal);
    throw error;
  }
}

export class BrandedFoodDatabaseService {
  private manifestUrl: string;
  private maxDownloadBytes: number;
  private maxDecompressedBytes: number;
  private repository?: BrandedFoodDatabaseStorage;
  private fetcher: typeof fetch;
  private usesDefaultFetcher: boolean;
  private clock: () => Date;
  private nowMs: () => number;
  private getAvailableStorageBytes: () => number | null | Promise<number | null>;
  private manifestCache: ManifestCache<BrandedFoodDatabaseManifest>;

  constructor(options: BrandedFoodDatabaseServiceOptions = {}) {
    this.manifestUrl = options.manifestUrl ?? getManifestUrl();
    this.maxDownloadBytes = options.maxDownloadBytes ?? DEFAULT_MAX_DOWNLOAD_BYTES;
    this.maxDecompressedBytes = options.maxDecompressedBytes ?? DEFAULT_MAX_DECOMPRESSED_BYTES;
    this.repository = options.repository;
    this.fetcher = options.fetcher ?? ((input, init) => fetch(input, init));
    this.usesDefaultFetcher = !options.fetcher;
    this.clock = options.clock ?? (() => new Date());
    this.nowMs = options.nowMs ?? (() => performance.now());
    this.getAvailableStorageBytes =
      options.getAvailableStorageBytes ??
      (() =>
        Platform.OS !== 'web' && typeof FileSystem.getFreeDiskStorageAsync === 'function'
          ? FileSystem.getFreeDiskStorageAsync()
          : null);
    this.manifestCache = new ManifestCache(
      'branded-food-database-manifest',
      this.manifestUrl,
      (value) => {
        const parsed = manifestSchema.safeParse(value);
        return parsed.success ? parsed.data : null;
      },
      options.cacheStorage,
      options.cacheTtlMs,
      options.cacheNow
    );
  }

  getInstalledDatabases(): InstalledFoodDatabase[] {
    return this.getRepository().findInstalled();
  }

  async remove(database: InstalledFoodDatabase): Promise<void> {
    const releaseMutation = beginMutation();
    try {
      await this.getRepository().remove(database);
    } finally {
      releaseMutation();
    }
  }

  async fetchManifest(
    options: ManifestFetchOptions<BrandedFoodDatabaseManifest> = {}
  ): Promise<BrandedFoodDatabaseManifest> {
    return this.manifestCache.fetch(() => this.fetchManifestFromNetwork(), options);
  }

  private async fetchManifestFromNetwork(): Promise<BrandedFoodDatabaseManifest> {
    const response = await githubArtifactFetch(this.fetcher, this.manifestUrl);
    if (!response.ok)
      throw (
        githubRateLimitError(response.status, response.headers) ??
        new Error('Could not load branded food database list.')
      );
    const text = await response.text();
    try {
      return parseJson(text, manifestSchema, 'Branded food database manifest');
    } catch {
      try {
        const index = parseJson(text, versionIndexSchema, 'Food seed version index');
        const verifiedVersions = index.versions
          .filter((version) => version.verified)
          .sort((a, b) => Date.parse(b.runAt) - Date.parse(a.runAt));
        const releasesByTag = await fetchGithubReleases(
          this.fetcher,
          verifiedVersions.map((version) => version.releaseTag)
        );
        const releases = await Promise.all(
          verifiedVersions.map(async (version) => {
            const releaseText = JSON.stringify(releasesByTag.get(version.releaseTag));
            const counts = await fetchReleaseFoodCounts(
              this.fetcher,
              version.assets?.manifest ?? releaseManifestUrl(releaseText)
            );
            return manifestFromGithubRelease(releaseText, version, counts);
          })
        );
        return {
          schemaVersion: 1,
          generatedAt: index.updatedAt,
          databases: releases.flatMap((release) => release.databases),
        };
      } catch (error) {
        if (error instanceof GithubRateLimitError) throw error;
        if (error instanceof Error && error.message.includes('verified branded')) throw error;
        const counts = await fetchReleaseFoodCounts(this.fetcher, releaseManifestUrl(text));
        return manifestFromGithubRelease(text, undefined, counts);
      }
    }
  }

  async install(
    item: BrandedFoodDatabaseManifestItem,
    onProgress?: (progress: BrandedFoodDatabaseProgress) => void,
    options: BrandedFoodDatabaseInstallOptions = {}
  ): Promise<InstalledFoodDatabase> {
    const releaseMutation = beginMutation();
    const abortController = new AbortController();
    const trackedInstall = trackBrandedDatabaseInstall(item, () => abortController.abort());
    const reportProgress = (progress: BrandedFoodDatabaseProgress) => {
      trackedInstall.updateProgress(progress);
      onProgress?.(progress);
    };
    const requestedSignal = options.signal;
    const forwardCancellation = () => {
      abortController.abort();
    };
    const temporaryFileUris = new Set<string>();
    const signal = abortController.signal;
    let committedDatabase: InstalledFoodDatabase | null = null;
    let activeStage: BrandedFoodDatabaseDiagnosticStage = 'download';
    let diagnosticsReported = false;
    const diagnostics: BrandedFoodDatabaseInstallDiagnostics = {
      event: 'branded_food_database_install',
      result: 'failed',
      databaseId: item.id,
      countryCode: item.countryCode,
      datasetVersion: item.version,
      compressedSizeBytes: item.sizeBytes ?? null,
      declaredFoodCount: item.foodCount ?? null,
      installedFoodCount: null,
      normalizationChunkSize: FOOD_NORMALIZATION_CHUNK_SIZE,
      normalizationChunkCount: 0,
      sqliteBatchSize: null,
      sqliteBatchCount: null,
      databaseSizeBeforeBytes: null,
      databaseSizeAfterBytes: null,
      firstValidFtsSearchSucceeded: null,
      cancellationStage: null,
      totalProcessingMs: null,
      durationsMs: {},
    };
    const finishDiagnostics = (result: BrandedFoodDatabaseInstallDiagnostics['result']) => {
      if (diagnosticsReported) return;
      diagnosticsReported = true;
      diagnostics.result = result;
      if (result === 'cancelled') diagnostics.cancellationStage = activeStage;
      reportInstallDiagnostics(diagnostics, options.onDiagnostics);
    };
    const timeStage = async <Value>(
      stage: BrandedFoodDatabaseDiagnosticStage,
      work: () => Value | Promise<Value>
    ): Promise<Value> => {
      activeStage = stage;
      const startedAt = this.nowMs();
      try {
        return await work();
      } finally {
        diagnostics.durationsMs[stage] = this.nowMs() - startedAt;
      }
    };

    try {
      if (requestedSignal?.aborted) abortController.abort();
      requestedSignal?.addEventListener('abort', forwardCancellation, { once: true });
      throwIfInstallCancelled(signal);
      if (item.sizeBytes && item.sizeBytes > this.maxDownloadBytes) {
        throw new Error('Database is larger than the configured storage limit.');
      }

      const availableStorageBytes = await this.getAvailableStorageBytes();
      if (availableStorageBytes !== null && Number.isFinite(availableStorageBytes)) {
        const requirement = calculateBrandedFoodDatabaseStorageRequirement(
          item,
          this.maxDownloadBytes,
          this.maxDecompressedBytes
        );
        if (availableStorageBytes < requirement.totalBytes) {
          throw new BrandedFoodDatabaseInsufficientStorageError(
            requirement.totalBytes,
            availableStorageBytes
          );
        }
      }
      throwIfInstallCancelled(signal);

      reportProgress({
        stage: 'downloading',
        receivedBytes: 0,
        totalBytes: item.sizeBytes ?? null,
      });
      let lastReportedDownloadBytes = 0;
      const reportDownloadProgress = (receivedBytes: number, totalBytes: number | null) => {
        const isFirstUpdate = lastReportedDownloadBytes === 0 && receivedBytes > 0;
        const crossedMinimumDelta =
          receivedBytes - lastReportedDownloadBytes >= MIN_DOWNLOAD_PROGRESS_BYTES;
        const isComplete = totalBytes !== null && receivedBytes >= totalBytes;
        if (!isFirstUpdate && !crossedMinimumDelta && !isComplete) return;
        lastReportedDownloadBytes = receivedBytes;
        reportProgress({ stage: 'downloading', receivedBytes, totalBytes });
      };
      let download: DownloadBytesResult;
      try {
        const canUseNativeFileProcessing = canProcessDatabaseFileNative();
        if (
          this.usesDefaultFetcher &&
          (Platform.OS === 'android' || Platform.OS === 'ios') &&
          !canUseNativeFileProcessing
        ) {
          throw new Error('Native database file processing is unavailable.');
        }
        download = await timeStage('download', () => {
          const startDownload = () =>
            this.usesDefaultFetcher &&
            Platform.OS !== 'web' &&
            canUseNativeFileProcessing &&
            FileSystem.cacheDirectory &&
            typeof FileSystem.createDownloadResumable === 'function'
              ? downloadBytesWithFileSystem(
                  item.url,
                  item.sizeBytes ?? null,
                  reportDownloadProgress,
                  () => reportProgress({ stage: 'processing' }),
                  signal
                )
              : this.usesDefaultFetcher &&
                  Platform.OS !== 'web' &&
                  typeof XMLHttpRequest !== 'undefined'
                ? downloadBytesWithXmlHttpRequest(
                    item.url,
                    item.sizeBytes ?? null,
                    reportDownloadProgress,
                    signal
                  )
                : downloadBytesWithFetch(
                    this.fetcher,
                    item.url,
                    item.sizeBytes ?? null,
                    reportDownloadProgress,
                    signal
                  );
          return isGithubArtifactUrl(item.url)
            ? githubArtifactRequest(startDownload)
            : startDownload();
        });
      } catch (error) {
        if (isBrandedFoodDatabaseInstallCancelledError(error) || signal?.aborted) throw error;
        if (error instanceof GithubRateLimitError) throw error;
        throw new Error('Download failed. Please check your internet connection and try again.');
      }
      diagnostics.durationsMs.fileRead = download.fileReadMs;
      if (download.fileUri) temporaryFileUris.add(download.fileUri);
      diagnostics.durationsMs.download =
        (diagnostics.durationsMs.download ?? 0) - download.fileReadMs;
      const processingStartedAt = this.nowMs();

      throwIfInstallCancelled(signal);
      reportProgress({ stage: 'processing' });
      await waitForNextFrame();
      const expectedBytes = download.expectedBytes ?? item.sizeBytes ?? null;
      if (expectedBytes && expectedBytes > this.maxDownloadBytes) {
        throw new Error('Database is larger than the configured storage limit.');
      }
      let bytes = download.bytes;
      const { receivedBytes } = download;
      diagnostics.compressedSizeBytes = receivedBytes;
      if (receivedBytes > this.maxDownloadBytes) {
        throw new Error('Database is larger than the configured storage limit.');
      }
      reportProgress({
        stage: 'validating',
        receivedBytes,
        totalBytes: expectedBytes ?? receivedBytes,
      });
      await waitForNextFrame();

      await timeStage('checksum', async () => {
        throwIfInstallCancelled(signal);
        let matches: boolean;
        if (download.fileUri) {
          const nativeMatches = await matchesSha256FileNative(download.fileUri, item.sha256);
          if (nativeMatches === null) {
            throw new Error('Native database file validation is unavailable.');
          }
          matches = nativeMatches;
        } else {
          matches = await matchesSha256(bytes as Uint8Array, item.sha256);
        }
        throwIfInstallCancelled(signal);
        if (!matches) {
          throw new Error('Downloaded database did not match its manifest hash.');
        }
      });

      reportProgress({ stage: 'decompressing' });
      await waitForNextFrame();
      const compression: FoodSeedCompression =
        item.compression ?? (/\.gz(?:$|[?#])/i.test(item.url) ? 'gzip' : 'none');
      let text: string | undefined;
      const nativeDecompression =
        compression === 'gzip' && download.fileUri
          ? await timeStage('decompression', () =>
              decompressGzipFileNative(
                download.fileUri as string,
                this.maxDecompressedBytes,
                signal
              )
            )
          : null;
      if (compression === 'gzip' && download.fileUri && !nativeDecompression) {
        throw new Error('Native database decompression is unavailable.');
      }
      if (nativeDecompression) {
        temporaryFileUris.add(nativeDecompression.uri);
        throwIfInstallCancelled(signal);
      } else if (!(compression === 'none' && download.fileUri)) {
        text = await timeStage('decompression', () => {
          throwIfInstallCancelled(signal);
          return decompressFoodSeedText(
            bytes as Uint8Array,
            compression,
            this.maxDecompressedBytes
          );
        });
      }
      bytes = new Uint8Array(0);
      download.bytes = bytes;

      reportProgress({
        stage: 'parsing',
        completedItems: 0,
        ...(item.foodCount !== undefined ? { totalItems: item.foodCount } : {}),
      });
      await waitForNextFrame();
      const streamedPayloadUri =
        nativeDecompression?.uri ?? (compression === 'none' ? download.fileUri : undefined);
      let rawFoods: unknown[] | undefined;
      if (!streamedPayloadUri) {
        let parsed: unknown = await timeStage('jsonParse', () => {
          throwIfInstallCancelled(signal);
          try {
            return JSON.parse(text as string) as unknown;
          } catch {
            throw new Error('Branded food database is invalid.');
          }
        });
        text = undefined;
        rawFoods = await timeStage('schemaValidation', () => extractRawFoods(parsed));
        parsed = undefined;
        if (item.foodCount !== undefined && rawFoods.length !== item.foodCount) {
          throw new Error('Downloaded database food count did not match its manifest.');
        }
        reportProgress({
          stage: 'parsing',
          completedItems: rawFoods.length,
          ...(item.foodCount !== undefined ? { totalItems: item.foodCount } : {}),
        });
        diagnostics.normalizationChunkCount = Math.ceil(
          rawFoods.length / FOOD_NORMALIZATION_CHUNK_SIZE
        );
        diagnostics.installedFoodCount = rawFoods.length;
      }
      diagnostics.durationsMs.normalization = 0;

      throwIfInstallCancelled(signal);
      reportProgress({ stage: 'installing' });
      await waitForNextFrame();
      const now = this.clock().toISOString();
      const installed: InstalledFoodDatabase = {
        id: item.id,
        countryCode: item.countryCode,
        countryName: item.countryName,
        version: item.version,
        foodCount: rawFoods?.length ?? item.foodCount ?? 0,
        source: item.source,
        license: item.license ?? null,
        sha256: item.sha256.toLowerCase(),
        sizeBytes: item.sizeBytes ?? receivedBytes,
        installedAt: now,
        updatedAt: item.updatedAt ?? now,
      };
      activeStage = 'sqliteWrites';
      const storageDiagnosticsEnabled = isInstallDiagnosticsEnabled();
      reportProgress({
        stage: 'installing',
        completedItems: 0,
        ...(item.foodCount !== undefined ? { totalItems: item.foodCount } : {}),
      });
      const recordNormalization = (durationMs: number, completedItems?: number) => {
        diagnostics.durationsMs.normalization =
          (diagnostics.durationsMs.normalization ?? 0) + durationMs;
        if (completedItems !== undefined) {
          installed.foodCount = completedItems;
          diagnostics.installedFoodCount = completedItems;
          diagnostics.normalizationChunkCount = Math.ceil(
            completedItems / FOOD_NORMALIZATION_CHUNK_SIZE
          );
        }
      };
      const foodChunks = streamedPayloadUri
        ? normalizeStreamedFoodChunks(streamedPayloadUri, item, recordNormalization, signal)
        : normalizeFoodChunks(rawFoods as unknown[], item, recordNormalization, signal);
      await this.getRepository().install(installed, foodChunks, {
        totalItems: item.foodCount,
        nowMs: this.nowMs,
        throwIfCancelled: () => throwIfInstallCancelled(signal),
        onRowsProcessed: (completedItems, totalItems) => {
          reportProgress({
            stage: 'installing',
            completedItems,
            ...(totalItems !== undefined ? { totalItems } : {}),
          });
        },
        onCommitStarted: () => {
          reportProgress({ stage: 'finalizing' });
        },
        onCommitCompleted: () => {
          committedDatabase = installed;
          diagnostics.totalProcessingMs = this.nowMs() - processingStartedAt;
        },
        onDiagnostics: storageDiagnosticsEnabled
          ? (storageDiagnostics) => {
              diagnostics.durationsMs.sqliteWrites = storageDiagnostics.sqliteWritesMs;
              diagnostics.durationsMs.ftsSearch = storageDiagnostics.firstValidFtsSearchMs;
              diagnostics.sqliteBatchSize = storageDiagnostics.sqliteBatchSize;
              diagnostics.sqliteBatchCount = storageDiagnostics.sqliteBatchCount;
              diagnostics.databaseSizeBeforeBytes = storageDiagnostics.databaseSizeBeforeBytes;
              diagnostics.databaseSizeAfterBytes = storageDiagnostics.databaseSizeAfterBytes;
              diagnostics.firstValidFtsSearchSucceeded =
                storageDiagnostics.firstValidFtsSearchSucceeded;
            }
          : undefined,
      });
      throwIfInstallCancelled(signal);
      diagnostics.totalProcessingMs ??= this.nowMs() - processingStartedAt;
      reportProgress({ stage: 'optimizing' });
      await waitForNextFrame();
      throwIfInstallCancelled(signal);
      await timeStage('finalUiRefresh', () => options.finalizeAfterCommit?.());
      throwIfInstallCancelled(signal);
      reportProgress({ stage: 'complete' });
      finishDiagnostics('complete');
      return installed;
    } catch (error) {
      const cancelled = isBrandedFoodDatabaseInstallCancelledError(error) || signal?.aborted;
      if (cancelled && committedDatabase) {
        const repository = this.getRepository();
        (repository.rollbackInstall ?? repository.remove).call(repository, committedDatabase);
        committedDatabase = null;
        await options.finalizeAfterCommit?.();
      }
      finishDiagnostics(cancelled ? 'cancelled' : 'failed');
      if (cancelled && !isBrandedFoodDatabaseInstallCancelledError(error)) {
        throw new BrandedFoodDatabaseInstallCancelledError();
      }
      throw error;
    } finally {
      requestedSignal?.removeEventListener('abort', forwardCancellation);
      await Promise.all(
        [...temporaryFileUris].map((uri) =>
          FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined)
        )
      );
      releaseMutation();
      trackedInstall.finish();
    }
  }

  private getRepository(): BrandedFoodDatabaseStorage {
    if (!this.repository) {
      this.repository =
        Platform.OS === 'web'
          ? new WebBrandedFoodDatabaseRepository()
          : new BrandedFoodDatabaseRepository(getDatabase());
    }
    return this.repository;
  }
}
