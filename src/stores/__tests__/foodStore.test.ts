import type { Food } from '@/types';
import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';
import { addWebFood, clearWebFoodsForTests } from '../webFoods';

const mockFoodRepository = {
  create: jest.fn(),
  delete: jest.fn(),
  findAll: jest.fn(),
  findAllIncludingQuickAdd: jest.fn(),
  findFrequent: jest.fn(),
  findRecent: jest.fn(),
  getUsageStats: jest.fn(),
  update: jest.fn(),
};

function loadFoodStore(platform: 'android' | 'web'): typeof import('../foodStore').useFoodStore {
  jest.resetModules();
  let useFoodStore: typeof import('../foodStore').useFoodStore;
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({
      __esModule: true,
      Platform: { OS: platform },
    }));
    jest.doMock('@/db/database', () => ({
      getDatabase: jest.fn(() => ({})),
    }));
    jest.doMock('@/db/repositories/FoodRepository', () => ({
      FoodRepository: jest.fn(() => mockFoodRepository),
    }));
    useFoodStore = require('../foodStore').useFoodStore;
  });
  return useFoodStore!;
}

function food(source: Food['source']): Food {
  return {
    id: `food-${source}`,
    name: source === 'quick_add' ? 'Quick add' : 'Oats',
    caloriesPer100g: 100,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    servingSizeG: source === 'quick_add' ? null : 100,
    barcode: null,
    source,
    createdAt: '2026-05-22T00:00:00.000Z',
  };
}

describe('foodStore library foods', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    installMockLocalStorage();
    globalThis.localStorage.clear();
    mockFoodRepository.findAll.mockReturnValue([]);
    mockFoodRepository.findAllIncludingQuickAdd.mockReturnValue([]);
    mockFoodRepository.findFrequent.mockReturnValue([]);
    mockFoodRepository.findRecent.mockReturnValue([]);
    mockFoodRepository.getUsageStats.mockReturnValue(new Map());
  });

  it('does not append quick-add foods to the in-memory food library', () => {
    const useFoodStore = loadFoodStore('android');
    const quickAddFood = food('quick_add');

    useFoodStore.getState().addFood(quickAddFood);

    expect(mockFoodRepository.create).toHaveBeenCalledWith(quickAddFood);
    expect(useFoodStore.getState().foods).toEqual([]);
    expect(useFoodStore.getState().allFoods).toEqual([quickAddFood]);
  });

  it('appends non-quick-add foods to the in-memory food library', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFood = food('user');

    useFoodStore.getState().addFood(libraryFood);

    expect(useFoodStore.getState().foods).toEqual([libraryFood]);
    expect(useFoodStore.getState().allFoods).toEqual([libraryFood]);
  });

  it('loads library foods and all food rows into separate store fields', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFood = food('user');
    const quickAddFood = food('quick_add');
    mockFoodRepository.findAll.mockReturnValue([libraryFood]);
    mockFoodRepository.findAllIncludingQuickAdd.mockReturnValue([libraryFood, quickAddFood]);

    useFoodStore.getState().loadFoods();

    expect(useFoodStore.getState().foods).toEqual([libraryFood]);
    expect(useFoodStore.getState().allFoods).toEqual([libraryFood, quickAddFood]);
  });

  it('persists web foods and reloads them into a fresh store module', () => {
    const libraryFood = food('user');
    const quickAddFood = food('quick_add');

    clearWebFoodsForTests();
    addWebFood(libraryFood);
    addWebFood(quickAddFood);

    expect(globalThis.localStorage.getItem('calorie-tracker:foods')).not.toBeNull();

    jest.resetModules();
    const reloaded = require('../webFoods') as typeof import('../webFoods');

    expect(reloaded.findAllWebFoods()).toContainEqual(libraryFood);
    expect(reloaded.findAllWebFoods()).not.toContainEqual(quickAddFood);
    expect(reloaded.findAllWebFoodsIncludingQuickAdd()).toEqual(
      expect.arrayContaining([libraryFood, quickAddFood])
    );
  });
});
