import type { DiaryEntry, Food } from '@/types';

let mockPlatformOS: 'android' | 'web' = 'android';

jest.mock('react-native', () => ({
  __esModule: true,
  Platform: {
    get OS() {
      return mockPlatformOS;
    },
  },
}));

const mockDiaryRepository = {
  create: jest.fn(),
  delete: jest.fn(),
  deleteAll: jest.fn(),
  findAll: jest.fn(),
  findByDate: jest.fn(),
  findByDateRange: jest.fn(),
  findDailyNutritionByDateRange: jest.fn(),
  findDateBounds: jest.fn(),
  findLastServingForFood: jest.fn(),
  update: jest.fn(),
};

const mockWebFoodRepository = {
  addWebFood: jest.fn(),
  findAllWebFoods: jest.fn<Food[], []>(() => []),
  findAllWebFoodsIncludingQuickAdd: jest.fn<Food[], []>(() => []),
  findWebFoodByBarcode: jest.fn<Food | null, [string]>(() => null),
  findWebFoodsByIds: jest.fn<Food[], [string[]]>(() => []),
  removeWebFood: jest.fn(),
  updateWebFood: jest.fn(),
};

const mockWebDiaryEntryRepository = {
  addWebDiaryEntry: jest.fn(),
  clearWebDiaryEntries: jest.fn(),
  findAllWebEntries: jest.fn<DiaryEntry[], []>(() => []),
  findLastWebServingForFood: jest.fn(),
  findWebEntriesByDate: jest.fn(),
  findWebEntriesByDateRange: jest.fn(),
  removeWebDiaryEntry: jest.fn(),
  updateWebDiaryEntry: jest.fn(),
};

function diaryEntry(id: string): DiaryEntry {
  return {
    id,
    foodId: `food-${id}`,
    date: '2026-06-21',
    mealType: 'lunch',
    quantityG: 100,
    createdAt: '2026-06-21T12:00:00.000Z',
  };
}

function food(
  id: string,
  name: string,
  createdAt = '2026-06-21T12:00:00.000Z',
  source: Food['source'] = 'user'
): Food {
  return {
    id,
    name,
    caloriesPer100g: 100,
    proteinPer100g: 1,
    carbsPer100g: 20,
    fatPer100g: 1,
    servingSizeG: 100,
    barcode: null,
    source,
    createdAt,
  };
}

function loadStorageRepositories(
  platform: 'android' | 'web'
): typeof import('../storageRepositories') {
  jest.resetModules();
  mockPlatformOS = platform;
  let storageRepositories: typeof import('../storageRepositories');
  jest.isolateModules(() => {
    jest.doMock('@/db/database', () => ({
      getDatabase: jest.fn(() => ({})),
    }));
    jest.doMock('@/db/repositories/DiaryRepository', () => ({
      DiaryRepository: jest.fn(() => mockDiaryRepository),
    }));
    jest.doMock('@/stores/webFoods', () => mockWebFoodRepository);
    jest.doMock('@/stores/webDiaryEntries', () => mockWebDiaryEntryRepository);
    storageRepositories =
      require('../storageRepositories') as typeof import('../storageRepositories');
  });
  return storageRepositories!;
}

describe('store storage repository factories', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.values(mockDiaryRepository).forEach((mock) => mock.mockReset());
    Object.values(mockWebFoodRepository).forEach((mock) => mock.mockReset());
    Object.values(mockWebDiaryEntryRepository).forEach((mock) => mock.mockReset());
    mockWebFoodRepository.findAllWebFoods.mockReturnValue([]);
    mockWebFoodRepository.findAllWebFoodsIncludingQuickAdd.mockReturnValue([]);
    mockWebFoodRepository.findWebFoodByBarcode.mockReturnValue(null);
    mockWebDiaryEntryRepository.findAllWebEntries.mockReturnValue([]);
  });

  it('uses native SQLite repositories for non-web diary storage', () => {
    const { createDiaryEntryStorage } = loadStorageRepositories('android');
    const entry = diaryEntry('native');
    mockDiaryRepository.findByDate.mockReturnValue([entry]);

    const storage = createDiaryEntryStorage();

    expect(storage.storesHistoryEntriesInState).toBe(false);
    expect(storage.providesNutritionTotals).toBe(true);
    expect(storage.findByDate('2026-06-21')).toEqual([entry]);
    expect(mockDiaryRepository.findByDate).toHaveBeenCalledWith('2026-06-21');
  });

  it('uses the native diary repository for last serving lookup', () => {
    const { createDiaryEntryStorage } = loadStorageRepositories('android');
    const lastServing = {
      quantityG: 30,
      servingQuantity: 2,
      servingUnit: 'tbsp',
      mealType: 'breakfast',
    };
    mockDiaryRepository.findLastServingForFood.mockReturnValue(lastServing);

    const storage = createDiaryEntryStorage();

    expect(storage.findLastServingForFood('food-1')).toEqual(lastServing);
    expect(mockDiaryRepository.findLastServingForFood).toHaveBeenCalledWith('food-1');
  });

  it('pages only user-created web foods', () => {
    const { storeStorageTestUtils } = loadStorageRepositories('web');
    mockWebFoodRepository.findAllWebFoods.mockReturnValue([
      ...Array.from({ length: 45 }, (_, index) => food(`custom-${index}`, `Custom ${index}`)),
      food('bundled', 'Bundled', undefined, 'usda'),
      food('imported', 'Imported', undefined, 'openfoodfacts'),
    ]);
    const storage = storeStorageTestUtils.createWebFoodStorage();
    expect(storage.findCustom(40)).toHaveLength(40);
    expect(storage.findCustom(40, 40)).toHaveLength(5);
    expect(storage.findCustom(40).every((row) => row.source === 'user')).toBe(true);
  });

  it('limits, ranks, and pages search results from large web food datasets', () => {
    const { storeStorageTestUtils } = loadStorageRepositories('web');
    const foods = Array.from({ length: 50_000 }, (_, index) =>
      food(`food-${index}`, `Synthetic Apple Food ${index}`)
    );
    foods.push(food('recent-apple', 'Synthetic Apple Food Recent'));
    mockWebFoodRepository.findAllWebFoods.mockReturnValue(foods);
    mockWebDiaryEntryRepository.findAllWebEntries.mockReturnValue([
      {
        ...diaryEntry('recent'),
        foodId: 'recent-apple',
        createdAt: '2026-06-22T12:00:00.000Z',
      },
    ]);

    // Verify large-dataset behavior without a wall-clock limit, which depends on
    // machine speed and contention from other test workers.
    const storage = storeStorageTestUtils.createWebFoodStorage();
    const results = storage.search('synthetic apple food', 40);

    expect(results).toHaveLength(40);
    expect(results[0].id).toBe('recent-apple');
    expect(results.some((result) => result.id === 'food-0')).toBe(true);

    const nextPage = storage.search('synthetic apple food', 40, 40);
    expect(nextPage).toHaveLength(40);
    const firstPageIds = new Set(results.map((result) => result.id));
    expect(nextPage.every((result) => !firstPageIds.has(result.id))).toBe(true);
  });

  it('excludes quick-add foods from web search results', () => {
    const { storeStorageTestUtils } = loadStorageRepositories('web');
    const libraryFood = food('library', 'Searchable oats');
    const quickAddFood = food(
      'quick-add',
      'Hidden quick-add oats',
      '2026-06-21T12:00:00.000Z',
      'quick_add'
    );
    mockWebFoodRepository.findAllWebFoods.mockReturnValue([libraryFood, quickAddFood]);

    const storage = storeStorageTestUtils.createWebFoodStorage();

    expect(storage.search('')).toEqual([libraryFood]);
    expect(storage.search('oats')).toEqual([libraryFood]);
  });
});
