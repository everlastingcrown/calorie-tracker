import manifest from '../../generated/food-seed/foods.manifest.json';
import { bundledFoodSeed } from './foodSeed';
import type { Food } from '@/types';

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

interface GeneratedFoodManifestSource {
  sourceId: string;
  provider: string;
  releaseDate: string | null;
  license: string;
  stagingRecordCount: number;
}

interface GeneratedFoodManifest {
  generatedAt: string;
  stagingSchemaVersion: number;
  sources: GeneratedFoodManifestSource[];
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

function isGeneratedFoodManifest(value: unknown): value is GeneratedFoodManifest {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.generatedAt === 'string' &&
    typeof candidate.stagingSchemaVersion === 'number' &&
    Array.isArray(candidate.sources) &&
    candidate.sources.every((source) => {
      if (!source || typeof source !== 'object') return false;
      const entry = source as Record<string, unknown>;
      return (
        typeof entry.sourceId === 'string' &&
        typeof entry.provider === 'string' &&
        (entry.releaseDate === null || typeof entry.releaseDate === 'string') &&
        typeof entry.license === 'string' &&
        typeof entry.stagingRecordCount === 'number'
      );
    })
  );
}

function countFoodsBySource(foods: Pick<Food, 'source'>[]): Map<Food['source'], number> {
  const counts = new Map<Food['source'], number>();
  for (const food of foods) {
    counts.set(food.source, (counts.get(food.source) ?? 0) + 1);
  }
  return counts;
}

function generatedManifestToFoodManifest(
  generatedManifest: GeneratedFoodManifest,
  foods: Pick<Food, 'source'>[]
): FoodManifest {
  const counts = countFoodsBySource(foods);
  const providerCounts = new Map<string, number>();
  for (const source of generatedManifest.sources) {
    providerCounts.set(
      source.provider,
      (providerCounts.get(source.provider) ?? 0) + source.stagingRecordCount
    );
  }

  return {
    schemaVersion: 1,
    generatedAt: generatedManifest.generatedAt,
    sources: [
      {
        id: 'usda',
        name: 'USDA FoodData Central',
        licenseType: 'CC0 1.0 Universal (public domain)',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        licenseNotes:
          'FoodData Central requests that users list FoodData Central as the data source.',
        originalSourceUrl: 'https://fdc.nal.usda.gov/',
        derivedDatabaseUrl: 'https://github.com/everlastingcrown/calorie-tracker-data/releases',
        foodCount: counts.get('usda') ?? providerCounts.get('usda') ?? 0,
        usage: 'bundled',
        attribution:
          'Bundled USDA records are derived from FoodData Central. Attribution: U.S. Department of Agriculture, Agricultural Research Service, Beltsville Human Nutrition Research Center. FoodData Central. Available from https://fdc.nal.usda.gov/.',
      },
      {
        id: 'afcd',
        name: 'Australian Food Composition Database',
        licenseType: 'Creative Commons Attribution 4.0 Australia (CC BY 4.0)',
        licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
        licenseNotes:
          'FSANZ website material is CC BY 4.0 unless expressly noted otherwise, excluding FSANZ logos and third-party material.',
        originalSourceUrl: 'https://www.foodstandards.gov.au/science-data/monitoringnutrients/afcd',
        derivedDatabaseUrl: 'https://github.com/everlastingcrown/calorie-tracker-data/releases',
        foodCount: counts.get('afcd') ?? providerCounts.get('afcd') ?? 0,
        usage: 'bundled',
        attribution:
          'Bundled Australian food records are derived from Australian Food Composition Database data published by Food Standards Australia New Zealand. Attribution: Food Standards Australia New Zealand.',
      },
      {
        id: 'openfoodfacts',
        name: 'Open Food Facts',
        licenseType: 'Open Database License (ODbL) 1.0; Database Contents License (DbCL) 1.0',
        licenseUrl: 'https://opendatacommons.org/licenses/odbl/1-0/',
        licenseNotes:
          'Open Food Facts product images are licensed separately and are not bundled in the offline seed.',
        originalSourceUrl: 'https://world.openfoodfacts.org/',
        derivedDatabaseUrl: 'https://github.com/everlastingcrown/calorie-tracker-data/releases',
        foodCount: counts.get('openfoodfacts') ?? 0,
        usage: 'on_demand',
        attribution:
          'Open Food Facts product data is available under ODbL 1.0. The app does not bundle an Open Food Facts-derived branded database; selected foods are stored locally on the user device.',
      },
    ],
  };
}

export function parseFoodManifest(
  value: unknown,
  foods: Pick<Food, 'source'>[] = []
): FoodManifest {
  if (!value || typeof value !== 'object') {
    throw new Error('Food manifest must be an object.');
  }

  if (isGeneratedFoodManifest(value)) {
    return generatedManifestToFoodManifest(value, foods);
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

export const foodManifest = parseFoodManifest(manifest, bundledFoodSeed);
export const foodSourceAttributions = buildFoodSourceAttributions(foodManifest);
