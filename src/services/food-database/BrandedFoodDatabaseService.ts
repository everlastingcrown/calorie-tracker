import { z } from 'zod';
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { BrandedFoodDatabaseRepository } from '@/db/repositories/BrandedFoodDatabaseRepository';
import { getDatabase } from '@/db/database';
import type { Food, InstalledFoodDatabase, ServingUnit } from '@/types';
import { WebBrandedFoodDatabaseRepository } from './WebBrandedFoodDatabaseRepository';
import { countryNameForCode } from './supportedCountries';
import { byteLength, sha256Hex } from './sha256';

const DEFAULT_MANIFEST_URL =
  'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases/latest';
const DEFAULT_MAX_DOWNLOAD_BYTES = 300 * 1024 * 1024;
const SERVING_UNITS = ['g', 'cup', 'tbsp', 'tsp', 'fl_oz', 'small', 'medium', 'large'] as const;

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
});

const manifestSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string(),
  databases: z.array(manifestDatabaseSchema),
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

const foodSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  caloriesPer100g: z.number().nonnegative(),
  proteinPer100g: z.number().nonnegative(),
  carbsPer100g: z.number().nonnegative(),
  fatPer100g: z.number().nonnegative(),
  servingSizeG: z.number().positive().nullable(),
  servingQuantity: z.number().positive().nullable().optional(),
  servingUnit: z.string().min(1).nullable().optional(),
  servingDescription: z.string().nullable().optional(),
  servingWeightsG: z.record(z.string().min(1), z.number()).nullable().optional(),
  barcode: z.string().nullable(),
  source: z
    .enum(['user', 'openfoodfacts', 'usda', 'ausnut', 'afcd', 'branded_database', 'quick_add'])
    .default('branded_database'),
  countryCode: z.string().nullable().optional(),
  brandName: z.string().nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  license: z.string().nullable().optional(),
  sourceUpdatedAt: z.string().nullable().optional(),
  createdAt: z.string(),
});

const databasePayloadSchema = z.union([
  z.array(foodSchema),
  z.object({ foods: z.array(foodSchema) }),
]);

export type BrandedFoodDatabaseManifest = z.output<typeof manifestSchema>;
export type BrandedFoodDatabaseManifestItem = z.output<typeof manifestDatabaseSchema>;

export type BrandedFoodDatabaseProgressStage =
  | 'manifest'
  | 'downloading'
  | 'validating'
  | 'extracting'
  | 'installing'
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
  repository?: BrandedFoodDatabaseStorage;
  fetcher?: typeof fetch;
  clock?: () => Date;
}

export interface BrandedFoodDatabaseStorage {
  findInstalled: () => InstalledFoodDatabase[];
  install: (database: InstalledFoodDatabase, foods: Food[]) => void;
}

interface DownloadTextResult {
  text: string;
  receivedBytes: number;
  expectedBytes: number | null;
}

function getManifestUrl(): string {
  if (typeof process !== 'undefined' && process.env.EXPO_PUBLIC_BRANDED_FOOD_DB_MANIFEST_URL) {
    return process.env.EXPO_PUBLIC_BRANDED_FOOD_DB_MANIFEST_URL;
  }
  return DEFAULT_MANIFEST_URL;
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

function manifestFromGithubRelease(text: string): BrandedFoodDatabaseManifest {
  const release = parseJson(text, githubReleaseSchema, 'Branded food database release');
  const databases = release.assets
    .map((asset): BrandedFoodDatabaseManifestItem | null => {
      const match = /^foods-([a-z]{2})\.branded\.json$/i.exec(asset.name);
      const sha256 = asset.digest?.replace(/^sha256:/i, '');
      if (!match || !sha256 || !/^[a-f0-9]{64}$/i.test(sha256)) return null;

      const countryCode = match[1].toUpperCase();
      return {
        id: `off-${countryCode.toLowerCase()}`,
        countryCode,
        countryName: countryNameForCode(countryCode),
        version: release.tag_name,
        url: asset.browser_download_url,
        sha256,
        sizeBytes: asset.size,
        source: 'Open Food Facts',
        license: 'ODbL 1.0',
        updatedAt: release.published_at ?? undefined,
      };
    })
    .filter((database): database is BrandedFoodDatabaseManifestItem => database !== null)
    .sort((a, b) => a.countryName.localeCompare(b.countryName));

  return {
    schemaVersion: 1,
    generatedAt: release.published_at ?? new Date(0).toISOString(),
    databases,
  };
}

function extractFoods(
  payload: z.output<typeof databasePayloadSchema>
): z.output<typeof foodSchema>[] {
  return Array.isArray(payload) ? payload : payload.foods;
}

function waitForNextFrame(): Promise<void> {
  if (typeof requestAnimationFrame === 'function') {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }
  return new Promise((resolve) => setTimeout(resolve, 0));
}

async function normalizeFoods(
  rawFoods: z.output<typeof foodSchema>[],
  item: BrandedFoodDatabaseManifestItem,
  onProgress?: (completedItems: number, totalItems: number) => void
): Promise<Food[]> {
  const totalItems = rawFoods.length;
  const foods: Food[] = [];
  onProgress?.(0, totalItems);
  await waitForNextFrame();

  for (let index = 0; index < rawFoods.length; index += 500) {
    const chunk = rawFoods.slice(index, index + 500);
    foods.push(...chunk.map((food) => normalizeFood(food, item)));
    onProgress?.(foods.length, totalItems);
    if (index + 500 < rawFoods.length) {
      await waitForNextFrame();
    }
  }

  return foods;
}

function normalizeFood(
  food: z.output<typeof foodSchema>,
  item: BrandedFoodDatabaseManifestItem
): Food {
  const servingUnit = normalizeServingUnit(food.servingUnit);
  return {
    ...food,
    servingQuantity: servingUnit ? food.servingQuantity : undefined,
    servingUnit,
    servingWeightsG: normalizeServingWeights(food.servingWeightsG),
    source: 'branded_database',
    countryCode: food.countryCode ?? item.countryCode,
    license: food.license ?? item.license ?? null,
  };
}

function normalizeServingUnit(unit: string | null | undefined): ServingUnit | undefined {
  if (!unit) return undefined;
  return SERVING_UNITS.includes(unit as ServingUnit) ? (unit as ServingUnit) : undefined;
}

function normalizeServingWeights(
  weights: Record<string, number> | null | undefined
): Food['servingWeightsG'] {
  if (weights == null) return weights;

  const normalized: Partial<Record<ServingUnit, number>> = {};
  for (const unit of SERVING_UNITS) {
    const weight = weights[unit];
    if (typeof weight === 'number' && Number.isFinite(weight)) {
      normalized[unit] = weight;
    }
  }
  return normalized;
}

async function readResponseText(
  response: Response,
  expectedBytes: number | null,
  onDownloadProgress: (receivedBytes: number, totalBytes: number | null) => void
): Promise<DownloadTextResult> {
  if (!response.body) {
    const text = await response.text();
    const receivedBytes = byteLength(text);
    onDownloadProgress(receivedBytes, expectedBytes);
    return { text, receivedBytes, expectedBytes };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const chunks: string[] = [];
  let receivedBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;

    receivedBytes += value.byteLength;
    onDownloadProgress(receivedBytes, expectedBytes);
    chunks.push(decoder.decode(value, { stream: true }));
  }

  chunks.push(decoder.decode());
  const text = chunks.join('');
  return { text, receivedBytes: byteLength(text), expectedBytes };
}

async function downloadTextWithFetch(
  fetcher: typeof fetch,
  url: string,
  manifestSizeBytes: number | null,
  onDownloadProgress: (receivedBytes: number, totalBytes: number | null) => void
): Promise<DownloadTextResult> {
  const response = await fetcher(url);
  if (!response.ok) throw new Error('download failed');

  const contentLength = Number(response.headers.get('content-length'));
  const expectedBytes =
    Number.isFinite(contentLength) && contentLength > 0 ? contentLength : manifestSizeBytes;

  return readResponseText(response, expectedBytes ?? null, onDownloadProgress);
}

function downloadTextWithXmlHttpRequest(
  url: string,
  manifestSizeBytes: number | null,
  onDownloadProgress: (receivedBytes: number, totalBytes: number | null) => void
): Promise<DownloadTextResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let lastLoadedBytes = 0;
    let lastTotalBytes: number | null = manifestSizeBytes;

    xhr.open('GET', url);
    xhr.responseType = 'text';
    xhr.onprogress = (event) => {
      lastLoadedBytes = event.loaded;
      lastTotalBytes = event.lengthComputable && event.total > 0 ? event.total : manifestSizeBytes;
      onDownloadProgress(lastLoadedBytes, lastTotalBytes);
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error('download failed'));
        return;
      }

      const contentLength = Number(xhr.getResponseHeader('content-length'));
      const expectedBytes =
        Number.isFinite(contentLength) && contentLength > 0 ? contentLength : lastTotalBytes;
      const text =
        typeof xhr.responseText === 'string'
          ? xhr.responseText
          : typeof xhr.response === 'string'
            ? xhr.response
            : '';
      const receivedBytes = byteLength(text);
      if (receivedBytes !== lastLoadedBytes) {
        onDownloadProgress(receivedBytes, expectedBytes ?? null);
      }
      resolve({ text, receivedBytes, expectedBytes: expectedBytes ?? null });
    };
    xhr.onerror = () => reject(new Error('download failed'));
    xhr.ontimeout = () => reject(new Error('download failed'));
    xhr.onabort = () => reject(new Error('download failed'));
    xhr.send();
  });
}

async function downloadTextWithFileSystem(
  url: string,
  manifestSizeBytes: number | null,
  onDownloadProgress: (receivedBytes: number, totalBytes: number | null) => void
): Promise<DownloadTextResult> {
  if (!FileSystem.cacheDirectory) throw new Error('download failed');

  const fileUri = `${FileSystem.cacheDirectory}branded-food-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2)}.json`;
  let expectedBytes = manifestSizeBytes;

  try {
    const download = FileSystem.createDownloadResumable(
      url,
      fileUri,
      {},
      ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
        expectedBytes =
          totalBytesExpectedToWrite > 0 ? totalBytesExpectedToWrite : manifestSizeBytes;
        onDownloadProgress(totalBytesWritten, expectedBytes);
      }
    );
    const result = await download.downloadAsync();
    if (!result || result.status < 200 || result.status >= 300) {
      throw new Error('download failed');
    }

    const contentLength = Number(
      result.headers['content-length'] ?? result.headers['Content-Length']
    );
    if (Number.isFinite(contentLength) && contentLength > 0) {
      expectedBytes = contentLength;
    }

    const text = await FileSystem.readAsStringAsync(result.uri);
    const receivedBytes = byteLength(text);
    onDownloadProgress(receivedBytes, expectedBytes ?? receivedBytes);
    return { text, receivedBytes, expectedBytes: expectedBytes ?? null };
  } finally {
    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => undefined);
  }
}

export class BrandedFoodDatabaseService {
  private manifestUrl: string;
  private maxDownloadBytes: number;
  private repository?: BrandedFoodDatabaseStorage;
  private fetcher: typeof fetch;
  private usesDefaultFetcher: boolean;
  private clock: () => Date;

  constructor(options: BrandedFoodDatabaseServiceOptions = {}) {
    this.manifestUrl = options.manifestUrl ?? getManifestUrl();
    this.maxDownloadBytes = options.maxDownloadBytes ?? DEFAULT_MAX_DOWNLOAD_BYTES;
    this.repository = options.repository;
    this.fetcher = options.fetcher ?? ((input, init) => fetch(input, init));
    this.usesDefaultFetcher = !options.fetcher;
    this.clock = options.clock ?? (() => new Date());
  }

  getInstalledDatabases(): InstalledFoodDatabase[] {
    return this.getRepository().findInstalled();
  }

  async fetchManifest(): Promise<BrandedFoodDatabaseManifest> {
    const response = await this.fetcher(this.manifestUrl);
    if (!response.ok) throw new Error('Could not load branded food database list.');
    const text = await response.text();
    try {
      return parseJson(text, manifestSchema, 'Branded food database manifest');
    } catch {
      return manifestFromGithubRelease(text);
    }
  }

  async install(
    item: BrandedFoodDatabaseManifestItem,
    onProgress?: (progress: BrandedFoodDatabaseProgress) => void
  ): Promise<InstalledFoodDatabase> {
    if (item.sizeBytes && item.sizeBytes > this.maxDownloadBytes) {
      throw new Error('Database is larger than the configured storage limit.');
    }

    onProgress?.({ stage: 'downloading', receivedBytes: 0, totalBytes: item.sizeBytes ?? null });
    let download: DownloadTextResult;
    try {
      download =
        this.usesDefaultFetcher &&
        Platform.OS !== 'web' &&
        FileSystem.cacheDirectory &&
        typeof FileSystem.createDownloadResumable === 'function'
          ? await downloadTextWithFileSystem(
              item.url,
              item.sizeBytes ?? null,
              (receivedBytes, totalBytes) => {
                onProgress?.({ stage: 'downloading', receivedBytes, totalBytes });
              }
            )
          : this.usesDefaultFetcher &&
              Platform.OS !== 'web' &&
              typeof XMLHttpRequest !== 'undefined'
            ? await downloadTextWithXmlHttpRequest(
                item.url,
                item.sizeBytes ?? null,
                (receivedBytes, totalBytes) => {
                  onProgress?.({ stage: 'downloading', receivedBytes, totalBytes });
                }
              )
            : await downloadTextWithFetch(
                this.fetcher,
                item.url,
                item.sizeBytes ?? null,
                (receivedBytes, totalBytes) => {
                  onProgress?.({ stage: 'downloading', receivedBytes, totalBytes });
                }
              );
    } catch {
      throw new Error(`Could not download ${item.countryName} database.`);
    }

    const expectedBytes = download.expectedBytes ?? item.sizeBytes ?? null;
    if (expectedBytes && expectedBytes > this.maxDownloadBytes) {
      throw new Error('Database is larger than the configured storage limit.');
    }

    const { text, receivedBytes } = download;
    if (receivedBytes > this.maxDownloadBytes) {
      throw new Error('Database is larger than the configured storage limit.');
    }
    onProgress?.({
      stage: 'validating',
      receivedBytes,
      totalBytes: expectedBytes ?? receivedBytes,
    });

    const actualHash = sha256Hex(text);
    if (actualHash.toLowerCase() !== item.sha256.toLowerCase()) {
      throw new Error('Downloaded database did not match its manifest hash.');
    }

    const payload = parseJson(text, databasePayloadSchema, 'Branded food database');
    const rawFoods = extractFoods(payload);
    if (item.foodCount !== undefined && rawFoods.length !== item.foodCount) {
      throw new Error('Downloaded database food count did not match its manifest.');
    }
    const foods = await normalizeFoods(rawFoods, item, (completedItems, totalItems) => {
      onProgress?.({ stage: 'extracting', completedItems, totalItems });
    });

    onProgress?.({ stage: 'installing', receivedBytes, totalBytes: receivedBytes });
    const now = this.clock().toISOString();
    const installed: InstalledFoodDatabase = {
      id: item.id,
      countryCode: item.countryCode,
      countryName: item.countryName,
      version: item.version,
      foodCount: foods.length,
      source: item.source,
      license: item.license ?? null,
      sha256: item.sha256.toLowerCase(),
      sizeBytes: item.sizeBytes ?? receivedBytes,
      installedAt: now,
      updatedAt: item.updatedAt ?? now,
    };
    this.getRepository().install(installed, foods);
    onProgress?.({ stage: 'complete', receivedBytes, totalBytes: receivedBytes });
    return installed;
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
