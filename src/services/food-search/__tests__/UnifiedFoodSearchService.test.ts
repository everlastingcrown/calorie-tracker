import { getFoodSearchRetryMessage, UnifiedFoodSearchService } from '../UnifiedFoodSearchService';
import { openFoodFactsService } from '../index';
import { RateLimitError } from '../SearchErrors';
import type { IFoodSearchService } from '../FoodSearchService';
import type { Food } from '@/types';
import type { FoodUsageStat } from '@/utils/searchRanking';

jest.mock('../index', () => ({
  openFoodFactsService: {
    search: jest.fn(),
    findByBarcode: jest.fn(),
  },
}));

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
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('always includes personal foods first', async () => {
    const openFoodFactsSearch = jest.fn().mockResolvedValue([remoteApple]);
    const service = new UnifiedFoodSearchService(
      [
        {
          sourceId: 'openfoodfacts',
          title: 'Open Food Facts',
          service: source(openFoodFactsSearch),
        },
      ],
      []
    );

    const result = await service.search({
      query: 'apple',
      personalFoods: [apple],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(result.sections.map((section) => section.sourceId)).toEqual(['generic-foods']);
    expect(result.sections[0].foods).toEqual([apple, remoteApple]);
  });

  it('splits generic and branded foods while preserving ranking inside each section', async () => {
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
          sourceId: 'openfoodfacts',
          title: 'Open Food Facts',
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
      'generic-foods',
      'branded-foods',
    ]);
    expect(result.sections[0].foods).toEqual([apple, bundledBanana, usdaPear]);
    expect(result.sections[1].foods).toEqual([offBeans]);
  });

  it('puts recent matches in their own first section ahead of other results', async () => {
    const localPrefix: Food = {
      ...apple,
      id: 'local-apple-slices',
      name: 'Apple slices',
    };
    const networkExact: Food = {
      ...apple,
      id: 'usda-apple',
      source: 'usda',
    };
    const service = new UnifiedFoodSearchService(
      [
        {
          sourceId: 'openfoodfacts',
          title: 'Open Food Facts',
          service: source(jest.fn().mockResolvedValue([networkExact])),
        },
      ],
      []
    );

    const result = await service.search({
      query: 'apple',
      personalFoods: [localPrefix],
      usageStats: new Map([
        ['local-apple-slices', { useCount: 20, lastUsed: new Date().toISOString() }],
      ]),
    });

    expect(result.sections.map((section) => section.sourceId)).toEqual([
      'recent-foods',
      'generic-foods',
    ]);
    expect(result.sections[0]).toMatchObject({
      sourceId: 'recent-foods',
      title: 'Recently used',
    });
    expect(result.sections[0].foods.map((food) => food.id)).toEqual(['local-apple-slices']);
    expect(result.sections[1].foods.map((food) => food.id)).toEqual(['usda-apple']);
  });

  it('limits the recent section to foods used in the last 7 days ordered by most recent use', () => {
    jest.spyOn(Date, 'now').mockReturnValue(new Date('2026-06-28T12:00:00.000Z').getTime());
    const mostRecent: Food = {
      ...apple,
      id: 'recent-today',
      name: 'Apple today',
    };
    const olderRecent: Food = {
      ...apple,
      id: 'recent-yesterday',
      name: 'Apple yesterday',
    };
    const stale: Food = {
      ...apple,
      id: 'stale-apple',
      name: 'Apple stale',
    };
    const service = new UnifiedFoodSearchService([], []);

    const sections = service.getLocalSections({
      query: 'apple',
      personalFoods: [stale, olderRecent, mostRecent],
      usageStats: new Map([
        ['stale-apple', { useCount: 10, lastUsed: '2026-06-19T12:00:00.000Z' }],
        ['recent-yesterday', { useCount: 1, lastUsed: '2026-06-27T12:00:00.000Z' }],
        ['recent-today', { useCount: 1, lastUsed: '2026-06-28T08:00:00.000Z' }],
      ]),
    });

    expect(sections.map((section) => section.sourceId)).toEqual(['recent-foods', 'generic-foods']);
    expect(sections[0].foods.map((food) => food.id)).toEqual(['recent-today', 'recent-yesterday']);
    expect(sections[1].foods.map((food) => food.id)).toEqual(['stale-apple']);
  });

  it('prioritises same-country branded foods before other-country branded foods', async () => {
    const auFood: Food = {
      ...apple,
      id: 'openfoodfacts-au-bar',
      name: 'Protein bar',
      caloriesPer100g: 210,
      source: 'branded_database',
      countryCode: 'AU',
      barcode: '111',
    };
    const usFood: Food = {
      ...apple,
      id: 'openfoodfacts-us-bar',
      name: 'Protein bar',
      caloriesPer100g: 220,
      source: 'branded_database',
      countryCode: 'US',
      barcode: '222',
    };
    const service = new UnifiedFoodSearchService([
      {
        sourceId: 'openfoodfacts',
        title: 'Open Food Facts',
        service: source(jest.fn().mockResolvedValue([usFood, auFood])),
      },
    ]);

    const result = await service.search({
      query: 'protein bar',
      personalFoods: [],
      usageStats: new Map<string, FoodUsageStat>(),
      userCountryCode: 'AU',
    });

    expect(result.sections[0].foods.map((food) => food.id)).toEqual([
      'openfoodfacts-au-bar',
      'openfoodfacts-us-bar',
    ]);
  });

  it('keeps countryless foods unboosted while same-country foods move first', async () => {
    const auFood: Food = {
      ...apple,
      id: 'openfoodfacts-au-yoghurt',
      name: 'Greek yoghurt',
      caloriesPer100g: 80,
      source: 'branded_database',
      countryCode: 'AU',
      barcode: '111',
    };
    const genericFood: Food = {
      ...apple,
      id: 'usda-yoghurt',
      name: 'Greek yoghurt',
      caloriesPer100g: 90,
      source: 'usda',
      countryCode: null,
      barcode: '222',
    };
    const usFood: Food = {
      ...apple,
      id: 'openfoodfacts-us-yoghurt',
      name: 'Greek yoghurt',
      caloriesPer100g: 100,
      source: 'branded_database',
      countryCode: 'US',
      barcode: '333',
    };
    const service = new UnifiedFoodSearchService([
      {
        sourceId: 'openfoodfacts',
        title: 'Open Food Facts',
        service: source(jest.fn().mockResolvedValue([usFood, genericFood, auFood])),
      },
    ]);

    const result = await service.search({
      query: 'greek yoghurt',
      personalFoods: [],
      usageStats: new Map<string, FoodUsageStat>(),
      userCountryCode: 'AU',
    });

    expect(result.sections.map((section) => section.sourceId)).toEqual([
      'generic-foods',
      'branded-foods',
    ]);
    expect(result.sections[0].foods.map((food) => food.id)).toEqual(['usda-yoghurt']);
    expect(result.sections[1].foods.map((food) => food.id)).toEqual([
      'openfoodfacts-au-yoghurt',
      'openfoodfacts-us-yoghurt',
    ]);
  });

  it('filters search results to same-country and countryless foods when a country filter is active', async () => {
    const auFood: Food = {
      ...apple,
      id: 'openfoodfacts-au-cereal',
      name: 'Breakfast cereal',
      source: 'openfoodfacts',
      countryCode: 'AU',
      barcode: '111',
    };
    const genericFood: Food = {
      ...apple,
      id: 'usda-cereal',
      name: 'Breakfast cereal',
      caloriesPer100g: 99,
      source: 'usda',
      countryCode: null,
      barcode: '222',
    };
    const usFood: Food = {
      ...apple,
      id: 'openfoodfacts-us-cereal',
      name: 'Breakfast cereal',
      source: 'openfoodfacts',
      countryCode: 'US',
      barcode: '333',
    };
    const service = new UnifiedFoodSearchService([
      {
        sourceId: 'openfoodfacts',
        title: 'Open Food Facts',
        service: source(jest.fn().mockResolvedValue([usFood, genericFood, auFood])),
      },
    ]);

    const result = await service.search({
      query: 'breakfast cereal',
      personalFoods: [],
      usageStats: new Map<string, FoodUsageStat>(),
      userCountryCode: 'AU',
      countryFilterCode: 'AU',
    });

    expect(result.sections.map((section) => section.sourceId)).toEqual([
      'generic-foods',
      'branded-foods',
    ]);
    expect(result.sections[0].foods.map((food) => food.id)).toEqual(['usda-cereal']);
    expect(result.sections[1].foods.map((food) => food.id)).toEqual(['openfoodfacts-au-cereal']);
  });

  it('filters local personal and bundled foods by country when a country filter is active', () => {
    const auFood: Food = {
      ...apple,
      id: 'local-au-apple',
      name: 'Apple yoghurt',
      countryCode: 'AU',
    };
    const usFood: Food = {
      ...apple,
      id: 'local-us-apple',
      name: 'Apple yoghurt',
      countryCode: 'US',
    };
    const bundledGeneric: Food = {
      ...apple,
      id: 'usda-seed-apple-yoghurt',
      name: 'Apple yoghurt',
      caloriesPer100g: 99,
      source: 'usda',
      countryCode: null,
      barcode: '444',
    };
    const service = new UnifiedFoodSearchService([], [bundledGeneric]);

    const sections = service.getLocalSections({
      query: 'apple yoghurt',
      personalFoods: [usFood, auFood],
      usageStats: new Map<string, FoodUsageStat>(),
      userCountryCode: 'AU',
      countryFilterCode: 'AU',
    });

    expect(sections[0].foods.map((food) => food.id)).toEqual([
      'local-au-apple',
      'usda-seed-apple-yoghurt',
    ]);
  });

  it('prioritises bundled seed foods for the selected country', () => {
    const usSeedFood: Food = {
      ...apple,
      id: 'usda-seed-oats',
      name: 'Rolled oats',
      source: 'usda',
      countryCode: 'US',
    };
    const auSeedFood: Food = {
      ...apple,
      id: 'afcd-seed-oats',
      name: 'Rolled oats',
      caloriesPer100g: 379,
      source: 'afcd',
      countryCode: 'AU',
    };
    const service = new UnifiedFoodSearchService([], [usSeedFood, auSeedFood]);

    const sections = service.getLocalSections({
      query: 'rolled oats',
      personalFoods: [],
      usageStats: new Map<string, FoodUsageStat>(),
      userCountryCode: 'AU',
    });

    expect(sections[0].foods.map((food) => food.id)).toEqual(['afcd-seed-oats', 'usda-seed-oats']);
  });

  it('uses usage as the tie-breaker for same-quality local matches', () => {
    const now = new Date().toISOString();
    const unused: Food = {
      ...apple,
      id: 'unused',
      name: 'Apple sauce',
    };
    const frequent: Food = {
      ...apple,
      id: 'frequent',
      name: 'Apple slices',
    };
    const service = new UnifiedFoodSearchService([], []);

    const sections = service.getLocalSections({
      query: 'apple',
      personalFoods: [unused, frequent],
      usageStats: new Map([['frequent', { useCount: 3, lastUsed: now }]]),
    });

    expect(sections.map((section) => section.sourceId)).toEqual(['recent-foods', 'generic-foods']);
    expect(sections[0].foods.map((food) => food.id)).toEqual(['frequent']);
    expect(sections[1].foods.map((food) => food.id)).toEqual(['unused']);
  });

  it('skips network sources for empty queries', async () => {
    const openFoodFactsSearch = jest.fn();
    const service = new UnifiedFoodSearchService([
      {
        sourceId: 'openfoodfacts',
        title: 'Open Food Facts',
        service: source(openFoodFactsSearch),
      },
    ]);

    const result = await service.search({
      query: '',
      personalFoods: [apple],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(result.sections).toHaveLength(1);
    expect(openFoodFactsSearch).not.toHaveBeenCalled();
  });

  it('uses only Open Food Facts as the default online search provider', async () => {
    (openFoodFactsService.search as jest.Mock).mockResolvedValue([]);
    const service = new UnifiedFoodSearchService();

    const result = await service.searchNetworkSections('apple');

    expect(result.sections.map((section) => section.sourceId)).not.toContain('usda');
    expect(openFoodFactsService.search).toHaveBeenCalledWith('apple');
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

    expect(sections.map((section) => section.sourceId)).toEqual(['generic-foods']);
    expect(sections[0].foods).toEqual([
      apple,
      {
        ...apple,
        id: 'usda-seed-applesauce',
        name: 'Applesauce',
        caloriesPer100g: 68,
        source: 'usda',
      },
    ]);
  });

  it('does not scan bundled foods when database-backed local results fill the requested page', () => {
    const bundledApple = {
      ...apple,
      id: 'usda-seed-applesauce',
      name: 'Applesauce',
      source: 'usda' as const,
    };
    const service = new UnifiedFoodSearchService([], [bundledApple]);

    const sections = service.getLocalSections({
      query: 'app',
      personalFoods: [apple],
      usageStats: new Map<string, FoodUsageStat>(),
      maxLocalResults: 1,
    });

    expect(sections[0].foods).toEqual([apple]);
  });

  it('keeps bundled foods already present in personal foods as separate results', () => {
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

    expect(sections[0].foods).toEqual([apple, bundledApple]);
    expect(sections).toHaveLength(1);
  });

  it('does not duplicate a seeded food already returned by local storage', () => {
    const storedSeedApple: Food = {
      ...apple,
      id: 'usda-seed-apple',
      source: 'usda',
    };
    const service = new UnifiedFoodSearchService([], [{ ...storedSeedApple }]);

    const sections = service.getLocalSections({
      query: 'apple',
      personalFoods: [storedSeedApple],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(sections[0].foods).toEqual([storedSeedApple]);
  });

  it('does not duplicate identifiers returned by local and network searches', async () => {
    const networkApple = { ...remoteApple };
    const service = new UnifiedFoodSearchService([
      {
        sourceId: 'openfoodfacts',
        title: 'Open Food Facts',
        service: source(jest.fn().mockResolvedValue([networkApple])),
      },
    ]);

    const result = await service.searchNetworkSections(
      'apple',
      true,
      [remoteApple],
      new Map<string, FoodUsageStat>()
    );

    expect(result.sections[0].foods).toEqual([remoteApple]);
  });

  it('keeps near-matching local food names as separate results', () => {
    const banana: Food = {
      ...apple,
      id: 'local-banana',
      name: 'Banana',
      caloriesPer100g: 89,
      barcode: null,
    };
    const rawBanana: Food = {
      ...banana,
      id: 'usda-banana-raw',
      name: 'Banana - Raw',
      caloriesPer100g: 90,
      servingSizeG: 118,
      source: 'usda',
    };
    const service = new UnifiedFoodSearchService([], []);

    const sections = service.getLocalSections({
      query: 'banana',
      personalFoods: [banana, rawBanana],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(sections[0].foods).toEqual([banana, rawBanana]);
  });

  it('keeps foods that share a secondary barcode as separate results', () => {
    const localFood = {
      ...apple,
      id: 'local-brand-apple',
      name: 'Brand Apple',
      barcode: '111',
    };
    const bundledFood = {
      ...apple,
      id: 'branded-seed-apple',
      name: 'Seed Apple',
      barcode: '222',
      barcodes: ['111', '222'],
      source: 'branded_database' as const,
    };
    const service = new UnifiedFoodSearchService([], [bundledFood]);

    const sections = service.getLocalSections({
      query: 'apple',
      personalFoods: [localFood],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(sections.flatMap((section) => section.foods)).toEqual([localFood, bundledFood]);
    expect(sections.map((section) => section.sourceId)).toEqual(['generic-foods', 'branded-foods']);
  });

  it('keeps a source section with a message when a provider is rate-limited', async () => {
    const service = new UnifiedFoodSearchService(
      [
        {
          sourceId: 'openfoodfacts',
          title: 'Open Food Facts',
          service: source(jest.fn().mockRejectedValue(new RateLimitError('Open Food Facts'))),
        },
      ],
      []
    );

    const result = await service.search({
      query: 'apple',
      personalFoods: [],
      usageStats: new Map<string, FoodUsageStat>(),
    });

    expect(result.sections[1]).toMatchObject({
      sourceId: 'openfoodfacts',
      foods: [],
      status: 'unavailable',
      message: 'Open Food Facts rate limit reached. Please wait a moment before searching again.',
    });
    expect(getFoodSearchRetryMessage(result.sections)).toBe(
      'Open Food Facts rate limit reached. Please wait a moment before searching again.'
    );
  });

  it('does not return a retry message when online database search succeeds', async () => {
    const service = new UnifiedFoodSearchService(
      [
        {
          sourceId: 'openfoodfacts',
          title: 'Open Food Facts',
          service: source(jest.fn().mockResolvedValue([remoteApple])),
        },
      ],
      []
    );

    const result = await service.searchNetworkSections('apple');

    expect(getFoodSearchRetryMessage(result.sections)).toBeNull();
  });

  it('keeps duplicate network results as separate visible foods', async () => {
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
      proteinPer100g: 1,
      carbsPer100g: 12,
      fatPer100g: 0,
      barcode: null,
      source: 'usda',
    };
    const duplicateOrange = {
      ...orange,
      id: 'openfoodfacts-orange',
      proteinPer100g: 0,
      carbsPer100g: 0,
      source: 'openfoodfacts' as const,
    };
    const service = new UnifiedFoodSearchService([
      {
        sourceId: 'openfoodfacts',
        title: 'Open Food Facts',
        service: source(jest.fn().mockResolvedValue([orange])),
      },
      {
        sourceId: 'openfoodfacts',
        title: 'Open Food Facts',
        service: source(jest.fn().mockResolvedValue([barcodeMatch, duplicateOrange])),
      },
    ]);

    const result = await service.searchNetworkSections('apple', true, [localBarcodeFood]);

    expect(result.sections.flatMap((section) => section.foods)).toEqual([
      expect.objectContaining({ id: 'local-barcode-apple' }),
      expect.objectContaining({
        id: 'usda-orange',
        proteinPer100g: 1,
        carbsPer100g: 12,
      }),
      expect.objectContaining({ id: 'openfoodfacts-012345678905' }),
      expect.objectContaining({ id: 'openfoodfacts-orange' }),
    ]);
    expect(result.sections.map((section) => section.sourceId)).toEqual([
      'generic-foods',
      'branded-foods',
    ]);
  });

  it('returns a repository-matched personal food before remote lookup', async () => {
    const localFood: Food = {
      ...apple,
      id: 'local-milk',
      name: 'Milk',
      barcode: '0001112223334',
      barcodes: ['0001112223334', '0001112223335'],
    };
    const service = new UnifiedFoodSearchService();
    const findPersonalFoodByBarcode = jest.fn().mockReturnValue(localFood);

    await expect(service.findByBarcode('000111222-3335', findPersonalFoodByBarcode)).resolves.toBe(
      localFood
    );
    expect(findPersonalFoodByBarcode).toHaveBeenCalledWith('0001112223335');
    expect(openFoodFactsService.findByBarcode).not.toHaveBeenCalled();
  });

  it('finds bundled seed foods by secondary barcodes before remote lookup', async () => {
    const seedFood: Food = {
      ...apple,
      id: 'off-seed-cereal',
      name: 'Seed Cereal',
      source: 'branded_database',
      barcode: '9300000000010',
      barcodes: ['9300000000010', '9300000000011'],
    };
    const service = new UnifiedFoodSearchService([], [seedFood]);

    await expect(service.findByBarcode('9300000000011', () => null)).resolves.toBe(seedFood);
    expect(openFoodFactsService.findByBarcode).not.toHaveBeenCalled();
  });

  it('falls back to primary barcode and then remote barcode lookup', async () => {
    const remoteFood: Food = {
      ...apple,
      id: 'openfoodfacts-123',
      source: 'openfoodfacts',
      barcode: '123',
    };
    (openFoodFactsService.findByBarcode as jest.Mock).mockResolvedValue(remoteFood);
    const seedFood: Food = {
      ...apple,
      id: 'off-seed-primary',
      source: 'branded_database',
      barcode: '9300000000020',
      barcodes: [],
    };
    const service = new UnifiedFoodSearchService([], [seedFood]);

    await expect(service.findByBarcode('9300000000020', () => null)).resolves.toBe(seedFood);
    await expect(service.findByBarcode('123', () => null)).resolves.toBe(remoteFood);
    expect(openFoodFactsService.findByBarcode).toHaveBeenCalledWith('123');
  });
});
