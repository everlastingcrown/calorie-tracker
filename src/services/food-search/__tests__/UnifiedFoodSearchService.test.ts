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
    expect(result.sections[2].foods).toEqual([remoteApple]);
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
          id: 'usda-seed-apple',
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
    expect(sections[1].foods).toEqual([{ ...apple, id: 'usda-seed-apple', source: 'usda' }]);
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
});
