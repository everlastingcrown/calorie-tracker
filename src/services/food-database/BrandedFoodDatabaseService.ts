import { z } from 'zod';
import { Platform } from 'react-native';
import { BrandedFoodDatabaseRepository } from '@/db/repositories/BrandedFoodDatabaseRepository';
import { getDatabase } from '@/db/database';
import type { Food, InstalledFoodDatabase } from '@/types';
import { WebBrandedFoodDatabaseRepository } from './WebBrandedFoodDatabaseRepository';
import { byteLength, sha256Hex } from './sha256';

const DEFAULT_MANIFEST_URL =
  'https://api.github.com/repos/everlastingcrown/calorie-tracker-data/releases/latest';
const DEFAULT_MAX_DOWNLOAD_BYTES = 300 * 1024 * 1024;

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
  servingUnit: z
    .enum(['g', 'cup', 'tbsp', 'tsp', 'fl_oz', 'small', 'medium', 'large'])
    .nullable()
    .optional(),
  servingDescription: z.string().nullable().optional(),
  servingWeightsG: z
    .record(z.enum(['g', 'cup', 'tbsp', 'tsp', 'fl_oz', 'small', 'medium', 'large']), z.number())
    .nullable()
    .optional(),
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
  | 'installing'
  | 'complete';

export interface BrandedFoodDatabaseProgress {
  stage: BrandedFoodDatabaseProgressStage;
  receivedBytes?: number;
  totalBytes?: number | null;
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
  } catch (error) {
    throw new Error(`${label} is invalid.`);
  }
}

function countryNameForCode(countryCode: string): string {
  const code = countryCode.toUpperCase();
  const countryNames: Record<string, string> = {
    AT: 'Austria',
    AU: 'Australia',
    BE: 'Belgium',
    BR: 'Brazil',
    CA: 'Canada',
    CH: 'Switzerland',
    DE: 'Germany',
    DK: 'Denmark',
    EN: 'English',
    ES: 'Spain',
    FR: 'France',
    GB: 'United Kingdom',
    HK: 'Hong Kong',
    IE: 'Ireland',
    IN: 'India',
    IT: 'Italy',
    JP: 'Japan',
    MX: 'Mexico',
    NL: 'Netherlands',
    NZ: 'New Zealand',
    SE: 'Sweden',
    US: 'United States',
  };
  return countryNames[code] ?? code;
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

function normalizeFoods(
  payload: z.output<typeof databasePayloadSchema>,
  item: BrandedFoodDatabaseManifestItem
): Food[] {
  const foods = Array.isArray(payload) ? payload : payload.foods;
  return foods.map((food) => ({
    ...food,
    servingUnit: food.servingUnit ?? undefined,
    source: 'branded_database',
    countryCode: food.countryCode ?? item.countryCode,
    license: food.license ?? item.license ?? null,
  }));
}

async function readResponseText(
  response: Response,
  onDownloadProgress: (receivedBytes: number) => void
): Promise<string> {
  if (!response.body) {
    return response.text();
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
    onDownloadProgress(receivedBytes);
    chunks.push(decoder.decode(value, { stream: true }));
  }

  chunks.push(decoder.decode());
  return chunks.join('');
}

export class BrandedFoodDatabaseService {
  private manifestUrl: string;
  private maxDownloadBytes: number;
  private repository?: BrandedFoodDatabaseStorage;
  private fetcher: typeof fetch;
  private clock: () => Date;

  constructor(options: BrandedFoodDatabaseServiceOptions = {}) {
    this.manifestUrl = options.manifestUrl ?? getManifestUrl();
    this.maxDownloadBytes = options.maxDownloadBytes ?? DEFAULT_MAX_DOWNLOAD_BYTES;
    this.repository = options.repository;
    this.fetcher = options.fetcher ?? ((input, init) => fetch(input, init));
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
    const response = await this.fetcher(item.url);
    if (!response.ok) throw new Error(`Could not download ${item.countryName} database.`);
    const contentLength = Number(response.headers.get('content-length'));
    const expectedBytes =
      Number.isFinite(contentLength) && contentLength > 0 ? contentLength : item.sizeBytes;
    if (expectedBytes && expectedBytes > this.maxDownloadBytes) {
      throw new Error('Database is larger than the configured storage limit.');
    }

    const text = await readResponseText(response, (receivedBytes) => {
      onProgress?.({
        stage: 'downloading',
        receivedBytes,
        totalBytes: expectedBytes ?? null,
      });
    });
    const receivedBytes = byteLength(text);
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
    const foods = normalizeFoods(payload, item);
    if (item.foodCount !== undefined && foods.length !== item.foodCount) {
      throw new Error('Downloaded database food count did not match its manifest.');
    }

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
