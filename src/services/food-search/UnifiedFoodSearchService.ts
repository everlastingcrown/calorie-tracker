import { openFoodFactsService } from './index';
import { NetworkSearchError, RateLimitError } from './SearchErrors';
import type { IFoodSearchService } from './FoodSearchService';
import { bundledFoodSeed } from '@/data/foodSeed';
import type { Food } from '@/types';
import { computeKeywordRelevance, rankFoods, type FoodUsageStat } from '@/utils/searchRanking';

export type FoodSearchSourceId =
  | 'search-results'
  | 'recent-foods'
  | 'generic-foods'
  | 'branded-foods'
  | 'my-foods'
  | 'bundled-foods'
  | 'openfoodfacts';

export interface FoodSearchSection {
  sourceId: FoodSearchSourceId;
  title: string;
  foods: Food[];
  status: 'ready' | 'unavailable';
  message: string | null;
}

export interface UnifiedFoodSearchOptions {
  query: string;
  personalFoods: Food[];
  usageStats: Map<string, FoodUsageStat>;
  userCountryCode?: string | null;
  countryFilterCode?: string | null;
  includeNetworkSources?: boolean;
  maxLocalResults?: number;
}

export interface UnifiedFoodSearchResult {
  sections: FoodSearchSection[];
  networkSkipped: boolean;
}

type NetworkSource = {
  sourceId: Exclude<
    FoodSearchSourceId,
    | 'search-results'
    | 'recent-foods'
    | 'generic-foods'
    | 'branded-foods'
    | 'my-foods'
    | 'bundled-foods'
  >;
  title: string;
  service: IFoodSearchService;
};

const DEFAULT_NETWORK_SOURCES: NetworkSource[] = [
  { sourceId: 'openfoodfacts', title: 'Open Food Facts', service: openFoodFactsService },
];
const RECENT_USAGE_WINDOW_MS = 7 * 86_400_000;
const DUPLICATE_CALORIE_TOLERANCE_PER_100G = 5;

function isProbablyOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

function messageForError(error: unknown, title: string): string {
  if (error instanceof RateLimitError) {
    return `${title} rate limit reached. Please wait a moment before searching again.`;
  }
  if (error instanceof NetworkSearchError) {
    return `${title} is unavailable. Check your connection.`;
  }
  return `${title} is unavailable right now.`;
}

export function getFoodSearchRetryMessage(sections: FoodSearchSection[]): string | null {
  const unavailableSection = sections.find((section) => section.status === 'unavailable');
  if (!unavailableSection) return null;

  return (
    unavailableSection.message ??
    'Some food databases could not load. Check your connection and retry.'
  );
}

function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function roundedServingSize(food: Food): string | null {
  if (typeof food.servingSizeG !== 'number' || !Number.isFinite(food.servingSizeG)) return null;
  return food.servingSizeG.toFixed(1);
}

function foodDeduplicationKeys(food: Food): string[] {
  const keys: string[] = [];
  const barcodes = new Set([food.barcode, ...(food.barcodes ?? [])]);
  for (const barcode of barcodes) {
    const code = barcode?.trim();
    if (code) keys.push(`barcode:${code}`);
  }

  const name = normaliseName(food.name);
  const servingSize = roundedServingSize(food);
  if (name && servingSize) keys.push(`name-serving:${name}:${servingSize}`);

  return keys;
}

function sourceFoods(food: Food): Food[] {
  return food.mergedSourceFoods ?? [food];
}

function foodCompletenessScore(food: Food): number {
  return [
    food.caloriesPer100g > 0,
    food.proteinPer100g > 0,
    food.carbsPer100g > 0,
    food.fatPer100g > 0,
    typeof food.servingSizeG === 'number' && food.servingSizeG > 0,
    !!food.servingDescription,
    !!food.barcode,
    (food.barcodes?.length ?? 0) > 0,
    !!food.brandName,
    !!food.countryCode,
    !!food.imageUrl,
    !!food.license,
    !!food.sourceUpdatedAt,
  ].filter(Boolean).length;
}

function countryCodesAreCompatible(a: Food, b: Food): boolean {
  const aCountry = normaliseCountryCode(a.countryCode);
  const bCountry = normaliseCountryCode(b.countryCode);
  return !aCountry || !bCountry || aCountry === bCountry;
}

function foodsCanMerge(a: Food, b: Food, matchingKey: string): boolean {
  if (matchingKey.startsWith('barcode:')) return true;
  if (!countryCodesAreCompatible(a, b)) return false;

  return (
    Math.abs(Math.round(a.caloriesPer100g) - Math.round(b.caloriesPer100g)) <=
    DUPLICATE_CALORIE_TOLERANCE_PER_100G
  );
}

function mergeSourceFoods(primary: Food, duplicate: Food): Food {
  const candidates = [...sourceFoods(primary), ...sourceFoods(duplicate)];
  const uniqueCandidates = Array.from(new Map(candidates.map((food) => [food.id, food])).values());
  const bestFood = uniqueCandidates.reduce((best, food) =>
    foodCompletenessScore(food) > foodCompletenessScore(best) ? food : best
  );

  return {
    ...bestFood,
    mergedSourceFoods: uniqueCandidates,
  };
}

function mergeDuplicateFoods(foods: Food[], seenKeys: Set<string>): Food[] {
  const uniqueFoods: Food[] = [];
  const resultIndicesByKey = new Map<string, number[]>();

  for (const food of foods) {
    const keys = foodDeduplicationKeys(food);
    let duplicateKey: string | undefined;
    let duplicateIndex: number | undefined;

    keys.find((key) => {
      const matchingIndex = resultIndicesByKey
        .get(key)
        ?.find((index) => foodsCanMerge(uniqueFoods[index], food, key));
      if (matchingIndex === undefined) return false;

      duplicateKey = key;
      duplicateIndex = matchingIndex;
      return true;
    });

    if (duplicateKey) {
      if (duplicateIndex !== undefined) {
        const index = duplicateIndex;
        const mergedFood = mergeSourceFoods(uniqueFoods[index], food);
        uniqueFoods[index] = mergedFood;
        foodDeduplicationKeys(mergedFood).forEach((key) => {
          seenKeys.add(key);
          const indexes = resultIndicesByKey.get(key) ?? [];
          if (!indexes.includes(index)) {
            resultIndicesByKey.set(key, [...indexes, index]);
          }
        });
      }
      continue;
    }

    keys.forEach((key) => {
      seenKeys.add(key);
      const indexes = resultIndicesByKey.get(key) ?? [];
      resultIndicesByKey.set(key, [...indexes, uniqueFoods.length]);
    });
    uniqueFoods.push(food);
  }

  return uniqueFoods;
}

function normaliseCountryCode(countryCode: string | null | undefined): string | null {
  const normalised = countryCode?.trim().toUpperCase();
  return normalised || null;
}

export function foodMatchesCountryFilter(
  food: Pick<Food, 'countryCode'>,
  countryFilterCode?: string | null
): boolean {
  const filterCode = normaliseCountryCode(countryFilterCode);
  if (!filterCode) return true;

  const foodCountryCode = normaliseCountryCode(food.countryCode);
  return foodCountryCode === null || foodCountryCode === filterCode;
}

function filterFoodsByCountry(foods: Food[], countryFilterCode?: string | null): Food[] {
  return foods.filter((food) => foodMatchesCountryFilter(food, countryFilterCode));
}

function normaliseBarcode(barcode: string): string {
  return barcode.replace(/\D/g, '');
}

function foodBarcodes(food: Pick<Food, 'barcode' | 'barcodes'>): string[] {
  const codes = new Set<string>();

  for (const barcode of food.barcodes ?? []) {
    const code = normaliseBarcode(barcode);
    if (code) codes.add(code);
  }

  if (food.barcode) {
    const code = normaliseBarcode(food.barcode);
    if (code) codes.add(code);
  }

  return [...codes];
}

function foodMatchesBarcode(food: Pick<Food, 'barcode' | 'barcodes'>, barcode: string): boolean {
  return foodBarcodes(food).includes(barcode);
}

function searchResultsSection(foods: Food[]): FoodSearchSection {
  return {
    sourceId: 'search-results',
    title: 'Search Results',
    foods,
    status: 'ready',
    message: null,
  };
}

function isBrandedFood(food: Food): boolean {
  return food.source === 'branded_database' || food.source === 'openfoodfacts';
}

function recentUsageTime(
  food: Food,
  usageStats: Map<string, FoodUsageStat>,
  now = Date.now()
): number | null {
  const lastUsed = usageStats.get(food.id)?.lastUsed;
  if (!lastUsed) return null;

  const lastUsedTime = new Date(lastUsed).getTime();
  if (!Number.isFinite(lastUsedTime)) return null;
  return now - lastUsedTime <= RECENT_USAGE_WINDOW_MS ? lastUsedTime : null;
}

function splitSearchResultSections(
  foods: Food[],
  usageStats: Map<string, FoodUsageStat> = new Map()
): FoodSearchSection[] {
  const now = Date.now();
  const recentFoods = foods
    .filter((food) => recentUsageTime(food, usageStats, now) !== null)
    .sort((a, b) => {
      const recentDiff =
        (recentUsageTime(b, usageStats, now) ?? 0) - (recentUsageTime(a, usageStats, now) ?? 0);
      return recentDiff !== 0 ? recentDiff : a.name.localeCompare(b.name);
    });
  const otherFoods = foods.filter((food) => recentUsageTime(food, usageStats, now) === null);
  const genericFoods = otherFoods.filter((food) => !isBrandedFood(food));
  const brandedFoods = otherFoods.filter(isBrandedFood);
  const sections: FoodSearchSection[] = [];

  if (recentFoods.length > 0) {
    sections.push({
      sourceId: 'recent-foods',
      title: 'Recently used',
      foods: recentFoods,
      status: 'ready',
      message: null,
    });
  }

  if (genericFoods.length > 0) {
    sections.push({
      sourceId: 'generic-foods',
      title: 'Generic foods',
      foods: genericFoods,
      status: 'ready',
      message: null,
    });
  }

  if (brandedFoods.length > 0) {
    sections.push({
      sourceId: 'branded-foods',
      title: 'Branded foods',
      foods: brandedFoods,
      status: 'ready',
      message: null,
    });
  }

  if (sections.length > 0) return sections;
  return [searchResultsSection([])];
}

export function isSearchResultSection(section: Pick<FoodSearchSection, 'sourceId'>): boolean {
  return (
    section.sourceId === 'search-results' ||
    section.sourceId === 'recent-foods' ||
    section.sourceId === 'generic-foods' ||
    section.sourceId === 'branded-foods'
  );
}

function limitFoods(foods: Food[], limit: number | undefined): Food[] {
  return typeof limit === 'number' && limit >= 0 ? foods.slice(0, limit) : foods;
}

export class UnifiedFoodSearchService {
  constructor(
    private networkSources: NetworkSource[] = DEFAULT_NETWORK_SOURCES,
    private bundledFoods: Food[] = []
  ) {}

  getLocalSections({
    query,
    personalFoods,
    usageStats,
    userCountryCode,
    countryFilterCode,
    maxLocalResults,
  }: Omit<UnifiedFoodSearchOptions, 'includeNetworkSources'>): FoodSearchSection[] {
    const q = query.trim();
    const personalMatches = q
      ? personalFoods.filter((food) => computeKeywordRelevance(food, q) > 0)
      : personalFoods;
    const filteredPersonalMatches = filterFoodsByCountry(personalMatches, countryFilterCode);
    const rankedPersonalFoods = q
      ? rankFoods(filteredPersonalMatches, usageStats, q, userCountryCode)
      : filteredPersonalMatches;
    const personalResults = limitFoods(
      mergeDuplicateFoods(rankedPersonalFoods, new Set<string>()),
      maxLocalResults
    );

    if (!q) {
      return [
        {
          sourceId: 'my-foods',
          title: 'My Foods',
          foods: personalResults,
          status: 'ready',
          message: null,
        },
      ];
    }

    if (typeof maxLocalResults === 'number' && personalResults.length >= maxLocalResults) {
      return splitSearchResultSections(personalResults, usageStats);
    }

    const bundledMatches = filterFoodsByCountry(
      this.bundledFoods.filter((food) => computeKeywordRelevance(food, q) > 0),
      countryFilterCode
    );
    const seenKeys = new Set<string>();
    const localFoods = mergeDuplicateFoods(
      [...rankedPersonalFoods, ...rankFoods(bundledMatches, new Map(), q)],
      seenKeys
    );

    return splitSearchResultSections(
      limitFoods(rankFoods(localFoods, usageStats, q, userCountryCode), maxLocalResults),
      usageStats
    );
  }

  async searchNetworkSections(
    query: string,
    includeNetworkSources = true,
    existingFoods: Food[] = [],
    usageStats: Map<string, FoodUsageStat> = new Map(),
    userCountryCode?: string | null,
    countryFilterCode?: string | null
  ): Promise<{ sections: FoodSearchSection[]; networkSkipped: boolean }> {
    const q = query.trim();
    const networkSkipped = !includeNetworkSources || isProbablyOffline();
    if (!q || networkSkipped) {
      const sections =
        q && networkSkipped
          ? this.networkSources.map((source) => ({
              sourceId: source.sourceId,
              title: source.title,
              foods: [],
              status: 'unavailable' as const,
              message: 'Offline. Connect to search this source.',
            }))
          : [];
      return {
        sections,
        networkSkipped,
      };
    }

    const rawSections = await Promise.all(
      this.networkSources.map(async (source): Promise<FoodSearchSection> => {
        try {
          const foods = await source.service.search(query);
          return {
            sourceId: source.sourceId,
            title: source.title,
            foods,
            status: 'ready',
            message: null,
          };
        } catch (error) {
          return {
            sourceId: source.sourceId,
            title: source.title,
            foods: [],
            status: 'unavailable',
            message: messageForError(error, source.title),
          };
        }
      })
    );

    const seenKeys = new Set<string>();
    const deduplicatedFoods = mergeDuplicateFoods(
      [
        ...filterFoodsByCountry(existingFoods, countryFilterCode),
        ...rawSections.flatMap((section) =>
          section.status === 'ready' ? filterFoodsByCountry(section.foods, countryFilterCode) : []
        ),
      ],
      seenKeys
    );
    const unavailableSections = rawSections.filter((section) => section.status === 'unavailable');

    return {
      sections: [
        ...splitSearchResultSections(
          rankFoods(deduplicatedFoods, usageStats, q, userCountryCode),
          usageStats
        ),
        ...unavailableSections,
      ],
      networkSkipped,
    };
  }

  async search({
    query,
    personalFoods,
    usageStats,
    userCountryCode,
    countryFilterCode,
    includeNetworkSources = true,
    maxLocalResults,
  }: UnifiedFoodSearchOptions): Promise<UnifiedFoodSearchResult> {
    const localSections = this.getLocalSections({
      query,
      personalFoods,
      usageStats,
      userCountryCode,
      countryFilterCode,
      maxLocalResults,
    });
    const networkResult = await this.searchNetworkSections(
      query,
      includeNetworkSources,
      localSections.flatMap((section) => section.foods),
      usageStats,
      userCountryCode,
      countryFilterCode
    );
    return {
      sections: networkResult.sections.some(isSearchResultSection)
        ? networkResult.sections
        : [...localSections, ...networkResult.sections],
      networkSkipped: networkResult.networkSkipped,
    };
  }

  async findByBarcode(barcode: string, personalFoods: Food[]): Promise<Food | null> {
    const code = normaliseBarcode(barcode);
    if (!code) return null;

    const localMatch = personalFoods.find((food) => foodMatchesBarcode(food, code));
    if (localMatch) return localMatch;

    const bundledMatch = this.bundledFoods.find((food) => foodMatchesBarcode(food, code));
    if (bundledMatch) return bundledMatch;

    return openFoodFactsService.findByBarcode(code);
  }
}

export const unifiedFoodSearchService = new UnifiedFoodSearchService(
  DEFAULT_NETWORK_SOURCES,
  bundledFoodSeed
);
