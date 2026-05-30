import { UnifiedFoodSearchService } from '../UnifiedFoodSearchService';
import { RateLimitError } from '../SearchErrors';
import type { IFoodSearchService } from '../FoodSearchService';
import type { Food } from '@/types';
import type { FoodUsageStat } from '@/utils/searchRanking';

const apple: Food = {
  id: 'local-apple',
  name: 'Apple',
  caloriesPer100g: 52,
  proteinPer100g: 0.3,
  carbsPer100g: 14,
  fatPer100g: 0.2,
  servingSizeG: 100,
  barcode: null,
  source: 'user',
  createdAt: '2026-05-01T00:00:00.000Z',
};

const remoteApple: Food = {
  ...apple,
  id: 'usda-1',
  source: 'usda',
};

function source(search: jest.Mock): IFoodSearchService {
  return {
    search,
    findByBarcode: jest.fn(),
  };
}

describe('UnifiedFoodSearchService', () => {
  it('always includes personal foods first', async () => {
    const usdaSearch = jest.fn().mockResolvedValue([remoteApple]);
    const service = new UnifiedFoodSearchService([
      { sourceId: 'usda', title: 'USDA Database', service: source(usdaSearch) },
    ]);

    const result = await service.search({
      query: 'apple',
      personalFoods: [apple],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(result.sections.map((section) => section.sourceId)).toEqual([
      'my-foods',
      'bundled-foods',
      'usda',
    ]);
    expect(result.sections[0].foods).toEqual([apple]);
    expect(result.sections[2].foods).toEqual([]);
  });

  it('returns sections for personal, bundled, USDA, and Open Food Facts sources', async () => {
    const bundledBanana: Food = {
      ...apple,
      id: 'ausnut-banana',
      name: 'Banana',
      caloriesPer100g: 89,
      source: 'ausnut',
    };
    const usdaPear: Food = {
      ...apple,
      id: 'usda-pear',
      name: 'Pear',
      caloriesPer100g: 57,
      source: 'usda',
    };
    const offBeans: Food = {
      ...apple,
      id: 'openfoodfacts-beans',
      name: 'Beans',
      caloriesPer100g: 92,
      source: 'openfoodfacts',
      barcode: '737628064502',
    };
    const service = new UnifiedFoodSearchService(
      [
        {
          sourceId: 'usda',
          title: 'USDA Database',
          service: source(jest.fn().mockResolvedValue([usdaPear])),
        },
        {
          sourceId: 'openfoodfacts',
          title: 'Open Food Facts',
          service: source(jest.fn().mockResolvedValue([offBeans])),
        },
      ],
      [bundledBanana]
    );

    const result = await service.search({
      query: 'a',
      personalFoods: [apple],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(result.sections.map((section) => section.sourceId)).toEqual([
      'my-foods',
      'bundled-foods',
      'usda',
      'openfoodfacts',
    ]);
    expect(result.sections.flatMap((section) => section.foods)).toEqual([
      apple,
      bundledBanana,
      usdaPear,
      offBeans,
    ]);
  });

  it('skips network sources for empty queries', async () => {
    const usdaSearch = jest.fn();
    const service = new UnifiedFoodSearchService([
      { sourceId: 'usda', title: 'USDA Database', service: source(usdaSearch) },
    ]);

    const result = await service.search({
      query: '',
      personalFoods: [apple],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(result.sections).toHaveLength(1);
    expect(usdaSearch).not.toHaveBeenCalled();
  });

  it('builds local sections synchronously with bundled seed results', () => {
    const service = new UnifiedFoodSearchService(
      [],
      [
        {
          ...apple,
          id: 'usda-seed-applesauce',
          name: 'Applesauce',
          caloriesPer100g: 68,
          source: 'usda',
        },
      ]
    );

    const sections = service.getLocalSections({
      query: 'app',
      personalFoods: [apple],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(sections.map((section) => section.sourceId)).toEqual(['my-foods', 'bundled-foods']);
    expect(sections[0].foods).toEqual([apple]);
    expect(sections[1].foods).toEqual([
      {
        ...apple,
        id: 'usda-seed-applesauce',
        name: 'Applesauce',
        caloriesPer100g: 68,
        source: 'usda',
      },
    ]);
  });

  it('deduplicates bundled foods already present in personal foods', () => {
    const bundledApple = {
      ...apple,
      id: 'ausnut-apple',
      source: 'ausnut' as const,
    };
    const service = new UnifiedFoodSearchService([], [bundledApple]);

    const sections = service.getLocalSections({
      query: 'apple',
      personalFoods: [apple],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(sections[0].foods).toEqual([apple]);
    expect(sections[1].foods).toEqual([]);
  });

  it('keeps a source section with a message when a provider is rate-limited', async () => {
    const service = new UnifiedFoodSearchService([
      {
        sourceId: 'usda',
        title: 'USDA Database',
        service: source(jest.fn().mockRejectedValue(new RateLimitError('USDA database'))),
      },
    ]);

    const result = await service.search({
      query: 'apple',
      personalFoods: [],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(result.sections[2]).toMatchObject({
      sourceId: 'usda',
      foods: [],
      status: 'unavailable',
      message: 'USDA Database rate limit reached. Please wait a moment before searching again.',
    });
  });

  it('deduplicates network results against existing foods and earlier providers', async () => {
    const barcodeMatch = {
      ...apple,
      id: 'openfoodfacts-012345678905',
      barcode: '012345678905',
      source: 'openfoodfacts' as const,
    };
    const localBarcodeFood = {
      ...apple,
      id: 'local-barcode-apple',
      barcode: '012345678905',
    };
    const orange: Food = {
      ...apple,
      id: 'usda-orange',
      name: 'Orange',
      caloriesPer100g: 47,
      barcode: null,
      source: 'usda',
    };
    const duplicateOrange = {
      ...orange,
      id: 'openfoodfacts-orange',
      source: 'openfoodfacts' as const,
    };
    const service = new UnifiedFoodSearchService([
      {
        sourceId: 'usda',
        title: 'USDA Database',
        service: source(jest.fn().mockResolvedValue([orange])),
      },
      {
        sourceId: 'openfoodfacts',
        title: 'Open Food Facts',
        service: source(jest.fn().mockResolvedValue([barcodeMatch, duplicateOrange])),
      },
    ]);

    const result = await service.searchNetworkSections('fruit', true, [localBarcodeFood]);

    expect(result.sections[0].foods).toEqual([orange]);
    expect(result.sections[1].foods).toEqual([]);
  });
});
