import { z } from 'zod';
import { Platform } from 'react-native';
import { getDatabase } from '@/db/database';
import { replaceBundledFoodsAsync } from '@/db/seedFoods';
import { bundledFoodSeedRelease } from '@/data/foodSeedMetadata';
import { matchesSha256 } from '@/services/food-database/nativeSha256';
import { unifiedFoodSearchService } from '@/services/food-search/UnifiedFoodSearchService';
import { replaceWebBundledFoods } from '@/stores/webFoods';
import type { Food } from '@/types';
import { normalizeFoodQuality } from '@/utils/foodQuality';
import {
  ManifestCache,
  type ManifestCacheStorage,
  type ManifestFetchOptions,
} from '@/services/manifest-cache/ManifestCache';
import { githubArtifactFetch } from '@/services/github/GithubArtifactThrottle';
import { githubRateLimitError } from '@/services/github/GithubRateLimit';
import { decompressFoodSeedText, type FoodSeedCompression } from './compression';

export const FOOD_SEED_VERSION_INDEX_URL =
  'https://github.com/everlastingcrown/calorie-tracker-data/releases/download/food-seed-index/foods.versions.json';

export const SUPPORTED_FOOD_SEED_MAJOR_VERSIONS = [2] as const;
const MAX_COMPRESSED_SEED_BYTES = 20 * 1024 * 1024;
const MAX_DECOMPRESSED_SEED_BYTES = 100 * 1024 * 1024;

const versionSchema = z.object({
  versionId: z.string().min(1),
  semver: z.string().regex(/^\d+\.\d+\.\d+$/),
  compatibility: z.enum(['compatible', 'non-backward-compatible']),
  runAt: z.string().datetime(),
  verified: z.boolean(),
  releaseTag: z.string().min(1),
  compression: z.object({
    codec: z.string().min(1),
    mediaType: z.string().min(1),
    fileExtension: z.string().min(1),
  }),
  assets: z.object({
    generic: z.string().url(),
    brandedTemplate: z.string().url(),
    manifest: z.string().url(),
    sha256: z.string().regex(/^[a-f0-9]{64}$/i),
  }),
  changelog: z.array(z.string().min(1)).optional(),
});

const indexSchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: z.string().datetime(),
  latestVerified: z.string().min(1).nullable(),
  versions: z.array(versionSchema),
});

const releaseManifestSchema = z.object({
  release: z.object({
    versionId: z.string().min(1),
    semver: z.string().min(1),
    // This immutable snapshot can predate promotion; the version index is authoritative.
    verified: z.boolean(),
    releaseTag: z.string().min(1),
  }),
  changelog: z.array(z.string().min(1)).optional(),
});

const foodSchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    caloriesPer100g: z.number().nonnegative(),
    proteinPer100g: z.number().nonnegative(),
    carbsPer100g: z.number().nonnegative(),
    fatPer100g: z.number().nonnegative(),
    quality: z.enum(['high', 'medium', 'low']).nullable().optional(),
    servingSizeG: z.number().positive().nullable(),
    barcode: z.string().nullable(),
    source: z.enum(['usda', 'ausnut', 'afcd']),
    createdAt: z.string().min(1),
  })
  .passthrough();
const foodSeedSchema = z.array(foodSchema);
export type FoodSeedVersion = z.output<typeof versionSchema>;
export type FoodSeedVersionIndex = z.output<typeof indexSchema>;

export interface FoodSeedVersionServiceOptions {
  indexUrl?: string;
  fetcher?: typeof fetch;
  getInstalledVersionId?: () => string | null;
  installFoods?: (versionId: string, foods: Food[]) => void | Promise<void>;
  cacheStorage?: ManifestCacheStorage;
  cacheTtlMs?: number;
  now?: () => number;
}

function defaultInstalledVersionId(): string | null {
  if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
    return (
      globalThis.localStorage?.getItem('calorie-tracker:food-seed-installed-version') ??
      bundledFoodSeedRelease.versionId
    );
  }
  return (
    getDatabase().getFirstSync<{ value: string }>(
      "SELECT value FROM app_preferences WHERE key = 'foods_seed_schema_version'"
    )?.value ?? null
  );
}

async function defaultInstallFoods(versionId: string, foods: Food[]): Promise<void> {
  if (Platform.OS === 'web' || typeof globalThis.localStorage !== 'undefined') {
    replaceWebBundledFoods(foods);
    globalThis.localStorage?.setItem('calorie-tracker:food-seed-installed-version', versionId);
  } else {
    await replaceBundledFoodsAsync(getDatabase(), versionId, foods);
  }
}

function normalizeDownloadedFoods(foods: Food[]): Food[] {
  return foods.map((food) => ({
    ...food,
    quality: normalizeFoodQuality(food.quality),
    countryCode:
      food.countryCode ??
      (food.source === 'usda'
        ? 'US'
        : food.source === 'afcd' || food.source === 'ausnut'
          ? 'AU'
          : null),
  }));
}

function compareVersionsNewestFirst(a: FoodSeedVersion, b: FoodSeedVersion): number {
  const runComparison = Date.parse(b.runAt) - Date.parse(a.runAt);
  if (runComparison !== 0) return runComparison;
  return b.versionId.localeCompare(a.versionId);
}

export function foodSeedVersionsNewestFirst(index: FoodSeedVersionIndex): FoodSeedVersion[] {
  return [...index.versions].sort(compareVersionsNewestFirst);
}

export function verifiedFoodSeedVersions(index: FoodSeedVersionIndex): FoodSeedVersion[] {
  return foodSeedVersionsNewestFirst(index).filter((version) => version.verified);
}

export function latestVerifiedFoodSeedVersion(index: FoodSeedVersionIndex): FoodSeedVersion | null {
  const verified = verifiedFoodSeedVersions(index);
  return (
    verified.find((version) => version.versionId === index.latestVerified) ?? verified[0] ?? null
  );
}

export function isFoodSeedVersionSupported(version: Pick<FoodSeedVersion, 'semver'>): boolean {
  const major = Number(version.semver.split('.')[0]);
  return (SUPPORTED_FOOD_SEED_MAJOR_VERSIONS as readonly number[]).includes(major);
}

export function resolveFoodSeedVersion(
  index: FoodSeedVersionIndex,
  selectedVersionId: string | null
): FoodSeedVersion | null {
  const verified = verifiedFoodSeedVersions(index);
  return (
    verified.find((version) => version.versionId === selectedVersionId) ??
    latestVerifiedFoodSeedVersion(index)
  );
}

export class FoodSeedVersionService {
  private readonly indexUrl: string;
  private readonly fetcher: typeof fetch;
  private readonly getInstalledVersionId: () => string | null;
  private readonly installFoods: (versionId: string, foods: Food[]) => void | Promise<void>;
  private readonly indexCache: ManifestCache<FoodSeedVersionIndex>;

  constructor(options: FoodSeedVersionServiceOptions = {}) {
    this.indexUrl = options.indexUrl ?? FOOD_SEED_VERSION_INDEX_URL;
    this.fetcher = options.fetcher ?? ((input, init) => fetch(input, init));
    this.getInstalledVersionId = options.getInstalledVersionId ?? defaultInstalledVersionId;
    this.installFoods = options.installFoods ?? defaultInstallFoods;
    this.indexCache = new ManifestCache(
      'food-seed-version-index',
      this.indexUrl,
      (value) => {
        const parsed = indexSchema.safeParse(value);
        return parsed.success ? parsed.data : null;
      },
      options.cacheStorage,
      options.cacheTtlMs,
      options.now
    );
  }

  async fetchIndex(
    options: ManifestFetchOptions<FoodSeedVersionIndex> = {}
  ): Promise<FoodSeedVersionIndex> {
    return this.indexCache.fetch(async () => {
      const response = await githubArtifactFetch(this.fetcher, this.indexUrl);
      if (!response.ok)
        throw (
          githubRateLimitError(response.status, response.headers) ??
          new Error('Could not load food seed versions.')
        );

      const parsed = indexSchema.safeParse(await response.json());
      if (!parsed.success) throw new Error('Food seed version index is invalid.');
      return parsed.data;
    }, options);
  }

  installedVersionId(): string | null {
    return this.getInstalledVersionId();
  }

  async installVersion(version: FoodSeedVersion): Promise<boolean> {
    if (!version.verified) throw new Error('Only verified food seed versions can be installed.');
    if (!isFoodSeedVersionSupported(version)) {
      throw new Error(`Food seed ${version.semver} is not compatible with this app.`);
    }
    if (this.getInstalledVersionId() === version.versionId) {
      unifiedFoodSearchService.setBundledFoods([]);
      return false;
    }

    const manifestResponse = await githubArtifactFetch(this.fetcher, version.assets.manifest);
    if (!manifestResponse.ok)
      throw (
        githubRateLimitError(manifestResponse.status, manifestResponse.headers) ??
        new Error('Could not verify the selected food seed.')
      );
    const manifest = releaseManifestSchema.safeParse(await manifestResponse.json());
    if (
      !manifest.success ||
      manifest.data.release.versionId !== version.versionId ||
      manifest.data.release.semver !== version.semver ||
      manifest.data.release.releaseTag !== version.releaseTag
    ) {
      throw new Error('Selected food seed release metadata does not match its version index.');
    }

    const assetResponse = await githubArtifactFetch(this.fetcher, version.assets.generic);
    if (!assetResponse.ok)
      throw (
        githubRateLimitError(assetResponse.status, assetResponse.headers) ??
        new Error('Could not download the selected food seed.')
      );
    const contentLength = Number(assetResponse.headers.get('content-length'));
    if (Number.isFinite(contentLength) && contentLength > MAX_COMPRESSED_SEED_BYTES) {
      throw new Error('Selected food seed is larger than the app storage limit.');
    }
    const bytes = new Uint8Array(await assetResponse.arrayBuffer());
    if (bytes.byteLength > MAX_COMPRESSED_SEED_BYTES) {
      throw new Error('Selected food seed is larger than the app storage limit.');
    }
    if (!(await matchesSha256(bytes, version.assets.sha256))) {
      throw new Error(
        'Downloaded food seed did not match its version index hash. The current seed was kept.'
      );
    }

    let parsedFoods: z.output<typeof foodSeedSchema>;
    try {
      const compression = version.compression.codec as FoodSeedCompression;
      if (compression !== 'gzip' && compression !== 'none') {
        throw new Error('Unsupported compression codec.');
      }
      const text = decompressFoodSeedText(bytes, compression, MAX_DECOMPRESSED_SEED_BYTES);
      parsedFoods = foodSeedSchema.parse(JSON.parse(text));
    } catch {
      throw new Error('Selected food seed is corrupt or invalid. The current seed was kept.');
    }

    const foods = normalizeDownloadedFoods(parsedFoods as Food[]);
    await this.installFoods(version.versionId, foods);
    unifiedFoodSearchService.setBundledFoods([]);
    return true;
  }
}
