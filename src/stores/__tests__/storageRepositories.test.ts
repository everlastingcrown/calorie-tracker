import type { DiaryEntry } from '@/types';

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

function loadStorageRepositories(
  platform: 'android' | 'web'
): typeof import('../storageRepositories') {
  jest.resetModules();
  let storageRepositories: typeof import('../storageRepositories');
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({
      __esModule: true,
      Platform: { OS: platform },
    }));
    jest.doMock('@/db/database', () => ({
      getDatabase: jest.fn(() => ({})),
    }));
    jest.doMock('@/db/repositories/DiaryRepository', () => ({
      DiaryRepository: jest.fn(() => mockDiaryRepository),
    }));
    storageRepositories =
      require('../storageRepositories') as typeof import('../storageRepositories');
  });
  return storageRepositories!;
}

describe('store storage repository factories', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    Object.values(mockDiaryRepository).forEach((mock) => mock.mockReset());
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
});
