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
    const sections: FoodSearchSection[] = [
      {
        sourceId: 'my-foods',
        title: 'My Foods',
        foods: q ? rankFoods(personalMatches, usageStats) : personalMatches,
        status: 'ready',
        message: null,
      },
    ];

    if (q) {
      sections.push({
        sourceId: 'bundled-foods',
        title: 'Bundled Foods',
        foods: this.bundledFoods.filter((food) => food.name.toLowerCase().includes(q)),
        status: 'ready',
        message: null,
      });
    }

    return sections;
  }

  async searchNetworkSections(
    query: string,
    includeNetworkSources = true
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

    const sections = await Promise.all(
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

    return { sections, networkSkipped };
  }

  async search({
    query,
    personalFoods,
    usageStats,
    includeNetworkSources = true,
  }: UnifiedFoodSearchOptions): Promise<UnifiedFoodSearchResult> {
    const localSections = this.getLocalSections({ query, personalFoods, usageStats });
    const networkResult = await this.searchNetworkSections(query, includeNetworkSources);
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
