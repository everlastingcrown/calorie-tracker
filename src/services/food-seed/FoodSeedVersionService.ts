import { z } from 'zod';

export const FOOD_SEED_VERSION_INDEX_URL =
  'https://github.com/everlastingcrown/calorie-tracker-data/releases/download/food-seed-index/foods.versions.json';

export const SUPPORTED_FOOD_SEED_MAJOR_VERSIONS = [2] as const;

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
  }),
});

const indexSchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: z.string().datetime(),
  latestVerified: z.string().min(1).nullable(),
  versions: z.array(versionSchema),
});

export type FoodSeedVersion = z.output<typeof versionSchema>;
export type FoodSeedVersionIndex = z.output<typeof indexSchema>;

export interface FoodSeedVersionServiceOptions {
  indexUrl?: string;
  fetcher?: typeof fetch;
}

function compareVersionsNewestFirst(a: FoodSeedVersion, b: FoodSeedVersion): number {
  const runComparison = Date.parse(b.runAt) - Date.parse(a.runAt);
  if (runComparison !== 0) return runComparison;
  return b.versionId.localeCompare(a.versionId);
}

export function verifiedFoodSeedVersions(index: FoodSeedVersionIndex): FoodSeedVersion[] {
  return index.versions.filter((version) => version.verified).sort(compareVersionsNewestFirst);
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

  constructor(options: FoodSeedVersionServiceOptions = {}) {
    this.indexUrl = options.indexUrl ?? FOOD_SEED_VERSION_INDEX_URL;
    this.fetcher = options.fetcher ?? fetch;
  }

  async fetchIndex(): Promise<FoodSeedVersionIndex> {
    const response = await this.fetcher(this.indexUrl);
    if (!response.ok) throw new Error('Could not load food seed versions.');

    const parsed = indexSchema.safeParse(await response.json());
    if (!parsed.success) throw new Error('Food seed version index is invalid.');
    return parsed.data;
  }
}
