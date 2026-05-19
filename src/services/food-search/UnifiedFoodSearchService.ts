import { openFoodFactsService, usdaFoodService } from './index';
import { NetworkSearchError, RateLimitError } from './SearchErrors';
import { bundledFoodSeed } from '@/data/bundledFoodSeed';
import type { IFoodSearchService } from './FoodSearchService';
import type { Food } from '@/types';
import { rankFoods, type FoodUsageStat } from '@/utils/searchRanking';

export type FoodSearchSourceId = 'my-foods' | 'bundled-foods' | 'usda' | 'openfoodfacts';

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
  includeNetworkSources?: boolean;
}

export interface UnifiedFoodSearchResult {
  sections: FoodSearchSection[];
  networkSkipped: boolean;
}

type NetworkSource = {
  sourceId: Exclude<FoodSearchSourceId, 'my-foods' | 'bundled-foods'>;
  title: string;
  service: IFoodSearchService;
};

const DEFAULT_NETWORK_SOURCES: NetworkSource[] = [
  { sourceId: 'usda', title: 'USDA Database', service: usdaFoodService },
  { sourceId: 'openfoodfacts', title: 'Open Food Facts', service: openFoodFactsService },
];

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

function normaliseName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function foodDeduplicationKeys(food: Food): string[] {
  const keys: string[] = [];
  const barcode = food.barcode?.trim();
  if (barcode) keys.push(`barcode:${barcode}`);

  const name = normaliseName(food.name);
  if (name) keys.push(`name-calories:${name}:${Math.round(food.caloriesPer100g)}`);

  return keys;
}

function filterDuplicateFoods(foods: Food[], seenKeys: Set<string>): Food[] {
  const uniqueFoods: Food[] = [];

  for (const food of foods) {
    const keys = foodDeduplicationKeys(food);
    if (keys.some((key) => seenKeys.has(key))) continue;

    keys.forEach((key) => seenKeys.add(key));
    uniqueFoods.push(food);
  }

  return uniqueFoods;
}

export class UnifiedFoodSearchService {
  constructor(
    private networkSources: NetworkSource[] = DEFAULT_NETWORK_SOURCES,
    private bundledFoods: Food[] = bundledFoodSeed
  ) {}

  getLocalSections({
    query,
    personalFoods,
    usageStats,
  }: Omit<UnifiedFoodSearchOptions, 'includeNetworkSources'>): FoodSearchSection[] {
    const q = query.trim().toLowerCase();
    const personalMatches = q
      ? personalFoods.filter((food) => food.name.toLowerCase().includes(q))
      : personalFoods;
    const seenKeys = new Set<string>();
    const rankedPersonalFoods = q ? rankFoods(personalMatches, usageStats) : personalMatches;
    const sections: FoodSearchSection[] = [
      {
        sourceId: 'my-foods',
        title: 'My Foods',
        foods: filterDuplicateFoods(rankedPersonalFoods, seenKeys),
        status: 'ready',
        message: null,
      },
    ];

    if (q) {
      const bundledMatches = this.bundledFoods.filter((food) =>
        food.name.toLowerCase().includes(q)
      );
      sections.push({
        sourceId: 'bundled-foods',
        title: 'Bundled Foods',
        foods: filterDuplicateFoods(bundledMatches, seenKeys),
        status: 'ready',
        message: null,
      });
    }

    return sections;
  }

  async searchNetworkSections(
    query: string,
    includeNetworkSources = true,
    existingFoods: Food[] = []
  ): Promise<{ sections: FoodSearchSection[]; networkSkipped: boolean }> {
    const q = query.trim();
    const networkSkipped = !includeNetworkSources || isProbablyOffline();
    if (!q || networkSkipped) {
      return {
        sections:
          q && networkSkipped
            ? this.networkSources.map((source) => ({
                sourceId: source.sourceId,
                title: source.title,
                foods: [],
                status: 'unavailable' as const,
                message: 'Offline. Connect to search this source.',
              }))
            : [],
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
    filterDuplicateFoods(existingFoods, seenKeys);

    const sections = rawSections.map((section) =>
      section.status === 'ready'
        ? { ...section, foods: filterDuplicateFoods(section.foods, seenKeys) }
        : section
    );

    return { sections, networkSkipped };
  }

  async search({
    query,
    personalFoods,
    usageStats,
    includeNetworkSources = true,
  }: UnifiedFoodSearchOptions): Promise<UnifiedFoodSearchResult> {
    const localSections = this.getLocalSections({ query, personalFoods, usageStats });
    const networkResult = await this.searchNetworkSections(
      query,
      includeNetworkSources,
      localSections.flatMap((section) => section.foods)
    );
    return {
      sections: [...localSections, ...networkResult.sections],
      networkSkipped: networkResult.networkSkipped,
    };
  }

  async findByBarcode(barcode: string, personalFoods: Food[]): Promise<Food | null> {
    const code = barcode.replace(/\D/g, '');
    if (!code) return null;

    const localMatch = personalFoods.find((food) => food.barcode === code);
    if (localMatch) return localMatch;

    return openFoodFactsService.findByBarcode(code);
  }
}

export const unifiedFoodSearchService = new UnifiedFoodSearchService();
