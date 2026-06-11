import manifest from '../../assets/foods.manifest.json';

export type FoodSourceUsage = 'bundled' | 'on_demand';

export interface FoodSourceManifestEntry {
  id: string;
  name: string;
  licenseType: string;
  licenseUrl: string;
  licenseNotes?: string;
  originalSourceUrl: string;
  derivedDatabaseUrl: string;
  foodCount: number;
  usage: FoodSourceUsage;
  attribution: string;
}

interface FoodManifest {
  schemaVersion: number;
  generatedAt: string;
  sources: FoodSourceManifestEntry[];
}

export interface FoodSourceAttribution extends FoodSourceManifestEntry {
  foodCountLabel: string;
  sourceLinkLabel: string;
  derivedLinkLabel: string;
}

function isFoodSourceUsage(value: unknown): value is FoodSourceUsage {
  return value === 'bundled' || value === 'on_demand';
}

function isValidSourceEntry(value: unknown): value is FoodSourceManifestEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Record<string, unknown>;

  return (
    typeof entry.id === 'string' &&
    typeof entry.name === 'string' &&
    typeof entry.licenseType === 'string' &&
    typeof entry.licenseUrl === 'string' &&
    (entry.licenseNotes === undefined || typeof entry.licenseNotes === 'string') &&
    typeof entry.originalSourceUrl === 'string' &&
    typeof entry.derivedDatabaseUrl === 'string' &&
    typeof entry.foodCount === 'number' &&
    Number.isInteger(entry.foodCount) &&
    entry.foodCount >= 0 &&
    isFoodSourceUsage(entry.usage) &&
    typeof entry.attribution === 'string'
  );
}

export function parseFoodManifest(value: unknown): FoodManifest {
  if (!value || typeof value !== 'object') {
    throw new Error('Food manifest must be an object.');
  }

  const candidate = value as Record<string, unknown>;
  if (candidate.schemaVersion !== 1) {
    throw new Error('Food manifest schema version is not supported.');
  }
  if (typeof candidate.generatedAt !== 'string') {
    throw new Error('Food manifest generatedAt must be a string.');
  }
  if (!Array.isArray(candidate.sources) || !candidate.sources.every(isValidSourceEntry)) {
    throw new Error('Food manifest sources are invalid.');
  }

  return candidate as unknown as FoodManifest;
}

export function formatFoodCount(count: number, usage: FoodSourceUsage): string {
  const countLabel = `${count.toLocaleString('en-US')} ${count === 1 ? 'food' : 'foods'}`;
  return usage === 'bundled' ? countLabel : `${countLabel} bundled; fetched on demand`;
}

export function buildFoodSourceAttributions(foodManifest: FoodManifest): FoodSourceAttribution[] {
  return foodManifest.sources.map((source) => ({
    ...source,
    foodCountLabel: formatFoodCount(source.foodCount, source.usage),
    sourceLinkLabel: `Open ${source.name} source`,
    derivedLinkLabel: `Open ${source.name} derived database`,
  }));
}

export const foodManifest = parseFoodManifest(manifest);
export const foodSourceAttributions = buildFoodSourceAttributions(foodManifest);
