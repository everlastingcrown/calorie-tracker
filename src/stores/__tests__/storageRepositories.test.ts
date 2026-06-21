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
    const { Platform } = require('react-native') as typeof import('react-native');
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      get: () => platform,
    });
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
});
