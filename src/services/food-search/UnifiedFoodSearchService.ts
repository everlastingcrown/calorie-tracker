import { openFoodFactsService, usdaFoodService } from './index';
import { NetworkSearchError, RateLimitError } from './SearchErrors';
import type { IFoodSearchService } from './FoodSearchService';
import type { Food } from '@/types';
import { rankFoods, type FoodUsageStat } from '@/utils/searchRanking';

export type FoodSearchSourceId = 'my-foods' | 'usda' | 'openfoodfacts';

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
  sourceId: Exclude<FoodSearchSourceId, 'my-foods'>;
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
  constructor(private networkSources: NetworkSource[] = DEFAULT_NETWORK_SOURCES) {}

  async search({
    query,
    personalFoods,
    usageStats,
    includeNetworkSources = true,
  }: UnifiedFoodSearchOptions): Promise<UnifiedFoodSearchResult> {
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

    const networkSkipped = !includeNetworkSources || isProbablyOffline();
    if (!q || networkSkipped) {
      if (q && networkSkipped) {
        for (const source of this.networkSources) {
          sections.push({
            sourceId: source.sourceId,
            title: source.title,
            foods: [],
            status: 'unavailable',
            message: 'Offline. Connect to search this source.',
          });
        }
      }
      return { sections, networkSkipped };
    }

    const networkSections = await Promise.all(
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

    return { sections: [...sections, ...networkSections], networkSkipped };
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
