import type { Food } from '@/types';
import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';
import { addWebFood, clearWebFoodsForTests } from '../webFoods';
import { clearWebDiaryEntriesForTests } from '../webDiaryEntries';

const mockFoodRepository = {
  create: jest.fn(),
  delete: jest.fn(),
  findAllPortable: jest.fn(),
  findCustom: jest.fn(),
  findByBarcode: jest.fn(),
  findByIds: jest.fn(),
  findFrequent: jest.fn(),
  getHiddenRecentFoodIds: jest.fn(),
  hideRecentFood: jest.fn(),
  findRecent: jest.fn(),
  getUsageStat: jest.fn(),
  getUsageStats: jest.fn(),
  search: jest.fn(),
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
    mockFoodRepository.findAllPortable.mockReturnValue([]);
    mockFoodRepository.findByBarcode.mockReturnValue(null);
    mockFoodRepository.findByIds.mockReturnValue([]);
    mockFoodRepository.findFrequent.mockReturnValue([]);
    mockFoodRepository.getHiddenRecentFoodIds.mockReturnValue([]);
    mockFoodRepository.hideRecentFood.mockImplementation((foodId: string) => [foodId]);
    mockFoodRepository.findRecent.mockReturnValue([]);
    mockFoodRepository.getUsageStat.mockReturnValue(null);
    mockFoodRepository.getUsageStats.mockReturnValue(new Map());
    mockFoodRepository.search.mockReturnValue([]);
  });

  it('replaces updated cached rows and evicts removed rows using only referenced IDs', () => {
    const store = loadFoodStore('android');
    const cached = food('usda');
    const quickAdd = food('quick_add');
    const updated = { ...cached, caloriesPer100g: 250, proteinPer100g: 12 };
    store.setState({ allFoods: [cached, quickAdd, { ...cached, id: 'removed' }], foods: [cached] });
    mockFoodRepository.findByIds.mockReturnValue([updated, quickAdd]);

    store.getState().reloadCachedFoods([cached.id, 'weekly-reference']);

    expect(mockFoodRepository.findByIds).toHaveBeenCalledWith([
      cached.id,
      quickAdd.id,
      'removed',
      'weekly-reference',
    ]);
    expect(store.getState().allFoods).toEqual([updated, quickAdd]);
    expect(store.getState().foods).toEqual([updated]);
    expect(mockFoodRepository.findAllPortable).not.toHaveBeenCalled();
  });

  it('pages custom foods without loading the installed library', () => {
    const store = loadFoodStore('android');
    mockFoodRepository.findCustom.mockReturnValue([food('user')]);
    expect(store.getState().findCustomFoods(40, 80)).toEqual([food('user')]);
    expect(mockFoodRepository.findCustom).toHaveBeenCalledWith(40, 80);
    expect(mockFoodRepository.findAllPortable).not.toHaveBeenCalled();
  });

  it('adds a previously uncached edited food so diary rows immediately use its new nutrition', () => {
    const store = loadFoodStore('android');
    const edited = { ...food('user'), caloriesPer100g: 250 };
    store.getState().updateFood(edited);
    expect(store.getState().allFoods).toEqual([edited]);
    expect(store.getState().foods).toEqual([edited]);
  });

  it('updates cached nutrition without sorting unrelated foods', () => {
    const store = loadFoodStore('android');
    const cached = [
      { ...food('user'), id: 'z', name: 'Zucchini' },
      { ...food('user'), id: 'a', name: 'Apple' },
    ];
    store.setState({ foods: cached, allFoods: cached });
    const edited = { ...cached[0], caloriesPer100g: 250 };
    store.getState().updateFood(edited);
    expect(store.getState().allFoods).toEqual([edited, cached[1]]);
    expect(store.getState().foods).toEqual([edited, cached[1]]);
  });

  it('finds a food by barcode without loading the food library', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFood = { ...food('user'), barcode: '012345678905' };
    mockFoodRepository.findByBarcode.mockReturnValue(libraryFood);

    expect(useFoodStore.getState().findFoodByBarcode('012345678905')).toBe(libraryFood);
    expect(mockFoodRepository.findByBarcode).toHaveBeenCalledWith('012345678905');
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

  it('loads portable foods once and excludes quick-add rows from the library', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFood = food('user');
    const quickAddFood = food('quick_add');
    mockFoodRepository.findAllPortable.mockReturnValue([libraryFood, quickAddFood]);

    useFoodStore.getState().loadFoods();

    expect(useFoodStore.getState().foods).toEqual([libraryFood]);
    expect(useFoodStore.getState().allFoods).toEqual([libraryFood, quickAddFood]);
    expect(mockFoodRepository.findAllPortable).toHaveBeenCalledTimes(1);
  });

  it('keeps food CRUD bounded when a 600,000-row branded dataset is installed', () => {
    const useFoodStore = loadFoodStore('android');
    const personalFood = food('user');
    const addedFood = { ...food('user'), id: 'added-food', name: 'Added food' };
    const updatedFood = { ...personalFood, name: 'Updated food' };

    // The large installed library remains behind repository search. Initial
    // hydration returns only the portable rows that mutations need to update.
    mockFoodRepository.findAllPortable.mockReturnValue([personalFood]);
    useFoodStore.getState().loadFoods();
    const startedAt = performance.now();
    useFoodStore.getState().addFood(addedFood);
    useFoodStore.getState().updateFood(updatedFood);
    useFoodStore.getState().removeFood(addedFood.id);
    const durationMs = performance.now() - startedAt;

    expect(durationMs).toBeLessThan(500);
    expect(useFoodStore.getState().foods).toEqual([updatedFood]);
    expect(useFoodStore.getState().allFoods).toEqual([updatedFood]);
    expect(mockFoodRepository.create).toHaveBeenCalledWith(addedFood);
    expect(mockFoodRepository.update).toHaveBeenCalledWith(updatedFood);
    expect(mockFoodRepository.delete).toHaveBeenCalledWith(addedFood.id);
  });

  it('delegates native food search to the repository with a result window', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFood = food('user');
    mockFoodRepository.search.mockReturnValue([libraryFood]);

    const results = useFoodStore.getState().searchFoods('oats', 20, 40);

    expect(mockFoodRepository.search).toHaveBeenCalledWith('oats', 20, 40);
    expect(results).toEqual([libraryFood]);
  });

  it('loads only referenced foods and merges them into the cache', () => {
    const useFoodStore = loadFoodStore('android');
    const existingFood = { ...food('user'), id: 'existing', name: 'Apple' };
    const referencedFood = { ...food('user'), id: 'referenced', name: 'Oats' };
    mockFoodRepository.findByIds.mockReturnValue([referencedFood]);
    useFoodStore.setState({ foods: [existingFood], allFoods: [existingFood] });

    useFoodStore.getState().loadFoodsByIds(['referenced']);

    expect(mockFoodRepository.findByIds).toHaveBeenCalledWith(['referenced']);
    expect(useFoodStore.getState().allFoods).toEqual([existingFood, referencedFood]);
  });

  it('returns only requested prompt foods without loading or changing the food cache', () => {
    const useFoodStore = loadFoodStore('android');
    const referencedFood = { ...food('user'), id: 'referenced', name: 'Oats' };
    mockFoodRepository.findByIds.mockReturnValue([referencedFood]);

    expect(useFoodStore.getState().getFoodsByIds(['referenced'])).toEqual([referencedFood]);
    expect(mockFoodRepository.findByIds).toHaveBeenCalledWith(['referenced']);
    expect(useFoodStore.getState().allFoods).toEqual([]);
  });

  it('removes a cached food without deleting storage', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFood = food('user');
    useFoodStore.setState({
      foods: [libraryFood],
      allFoods: [libraryFood],
      frequentFoods: [libraryFood],
      recentFoods: [libraryFood],
    });

    useFoodStore.getState().removeFoodFromState(libraryFood.id);

    expect(mockFoodRepository.delete).not.toHaveBeenCalled();
    expect(useFoodStore.getState().allFoods).toEqual([]);
    expect(useFoodStore.getState().frequentFoods).toEqual([]);
    expect(useFoodStore.getState().recentFoods).toEqual([]);
  });

  it('refreshes one food usage stat without reloading all foods', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFood = food('user');
    const quickAddFood = food('quick_add');
    mockFoodRepository.getUsageStat.mockReturnValue({
      useCount: 2,
      lastUsed: '2026-06-12T08:00:00.000Z',
    });
    mockFoodRepository.findFrequent.mockReturnValue([libraryFood]);
    mockFoodRepository.findRecent.mockReturnValue([libraryFood]);
    useFoodStore.setState({
      foods: [libraryFood],
      allFoods: [libraryFood, quickAddFood],
      usageStats: new Map(),
    });

    useFoodStore.getState().refreshUsageForFood(libraryFood.id);

    expect(mockFoodRepository.getUsageStat).toHaveBeenCalledWith(libraryFood.id);
    expect(mockFoodRepository.getUsageStats).not.toHaveBeenCalled();
    expect(mockFoodRepository.findFrequent).toHaveBeenCalledWith(undefined);
    expect(mockFoodRepository.findRecent).toHaveBeenCalledWith(undefined);
    expect(useFoodStore.getState().usageStats.get(libraryFood.id)).toEqual({
      useCount: 2,
      lastUsed: '2026-06-12T08:00:00.000Z',
    });
    expect(useFoodStore.getState().recentFoods).toEqual([libraryFood]);
  });

  it('loads an uncached food while refreshing its usage', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFood = food('usda');
    mockFoodRepository.findByIds.mockReturnValue([libraryFood]);
    mockFoodRepository.getUsageStat.mockReturnValue({
      useCount: 1,
      lastUsed: '2026-06-12T08:00:00.000Z',
    });
    mockFoodRepository.findFrequent.mockReturnValue([libraryFood]);
    mockFoodRepository.findRecent.mockReturnValue([libraryFood]);

    useFoodStore.getState().refreshUsageForFood(libraryFood.id);

    expect(mockFoodRepository.findByIds).toHaveBeenCalledWith([libraryFood.id]);
    expect(useFoodStore.getState().allFoods).toEqual([libraryFood]);
    expect(useFoodStore.getState().recentFoods).toEqual([libraryFood]);

    useFoodStore.getState().refreshUsageForFood(libraryFood.id);

    expect(mockFoodRepository.findByIds).toHaveBeenCalledTimes(1);
    expect(useFoodStore.getState().allFoods).toEqual([libraryFood]);
    expect(useFoodStore.getState().recentFoods).toEqual([libraryFood]);
  });

  it('clears one food usage stat when no diary entries remain', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFood = food('user');
    useFoodStore.setState({
      foods: [libraryFood],
      allFoods: [libraryFood],
      recentFoods: [libraryFood],
      frequentFoods: [libraryFood],
      usageStats: new Map([[libraryFood.id, { useCount: 1, lastUsed: libraryFood.createdAt }]]),
    });

    useFoodStore.getState().refreshUsageForFood(libraryFood.id);

    expect(useFoodStore.getState().usageStats.has(libraryFood.id)).toBe(false);
    expect(useFoodStore.getState().recentFoods).toEqual([]);
    expect(useFoodStore.getState().frequentFoods).toEqual([]);
  });

  it('keeps diary usage refresh independent of a 100,000-food cache', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFoods = Array.from({ length: 100_000 }, (_, index) => ({
      ...food('usda'),
      id: `food-${index}`,
      name: `Food ${index}`,
    }));
    const originalAllFoods = libraryFoods;
    const originalFoods = libraryFoods;
    const affectedFood = libraryFoods[50_000];
    mockFoodRepository.getUsageStat.mockReturnValue({
      useCount: 3,
      lastUsed: '2026-06-12T08:00:00.000Z',
    });
    mockFoodRepository.findFrequent.mockReturnValue([affectedFood]);
    mockFoodRepository.findRecent.mockReturnValue([affectedFood]);
    useFoodStore.setState({
      foods: originalFoods,
      allFoods: originalAllFoods,
      usageStats: new Map(),
    });

    const startedAt = performance.now();
    useFoodStore.getState().refreshUsageForFood(affectedFood.id);
    const durationMs = performance.now() - startedAt;

    expect(durationMs).toBeLessThan(500);
    expect(useFoodStore.getState().allFoods).toBe(originalAllFoods);
    expect(useFoodStore.getState().foods).toBe(originalFoods);
    expect(mockFoodRepository.findByIds).not.toHaveBeenCalled();
    expect(useFoodStore.getState().frequentFoods).toEqual([affectedFood]);
    expect(useFoodStore.getState().recentFoods).toEqual([affectedFood]);
  });

  it('hides a recent food without deleting it from native storage', () => {
    const useFoodStore = loadFoodStore('android');
    const libraryFood = food('user');
    useFoodStore.setState({
      foods: [libraryFood],
      allFoods: [libraryFood],
      recentFoods: [libraryFood],
      hiddenRecentFoodIds: [],
    });

    useFoodStore.getState().hideRecentFood(libraryFood.id);

    expect(mockFoodRepository.hideRecentFood).toHaveBeenCalledWith(libraryFood.id);
    expect(mockFoodRepository.delete).not.toHaveBeenCalled();
    expect(useFoodStore.getState().recentFoods).toEqual([]);
    expect(useFoodStore.getState().allFoods).toEqual([libraryFood]);
    expect(useFoodStore.getState().hiddenRecentFoodIds).toEqual([libraryFood.id]);
  });

  it('hydrates hidden recent ids even when their authored food source is unavailable', () => {
    mockFoodRepository.getHiddenRecentFoodIds.mockReturnValue(['missing-seed-food']);
    const useFoodStore = loadFoodStore('android');

    useFoodStore.getState().loadFrequentAndRecent();

    expect(useFoodStore.getState().hiddenRecentFoodIds).toEqual(['missing-seed-food']);
    expect(useFoodStore.getState().recentFoods).toEqual([]);
  });

  it('persists web foods and reloads them into a fresh store module', () => {
    const libraryFood = { ...food('user'), barcode: '012345678905' };
    const quickAddFood = food('quick_add');

    clearWebFoodsForTests();
    clearWebDiaryEntriesForTests();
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
    expect(reloaded.findWebFoodByBarcode('0123 4567 8905')).toEqual(libraryFood);
  });

  it('does not load bundled seed foods into the web food library', () => {
    clearWebFoodsForTests();

    jest.resetModules();
    const reloaded = require('../webFoods') as typeof import('../webFoods');

    expect(reloaded.findAllWebFoods()).toEqual([]);
    expect(reloaded.findAllWebFoodsIncludingQuickAdd()).toEqual([]);
  });

  it('loads web recent, frequent, and usage stats from diary history', () => {
    const foodStore = require('../foodStore') as typeof import('../foodStore');
    const oats = { ...food('user'), id: 'oats', name: 'Oats' };
    const yogurt = { ...food('user'), id: 'yogurt', name: 'Yogurt' };
    const usageStats = foodStore.getFoodUsageStats([
      {
        id: 'entry-1',
        foodId: oats.id,
        date: '2026-06-10',
        mealType: 'breakfast',
        quantityG: 100,
        createdAt: '2026-06-10T08:00:00.000Z',
      },
      {
        id: 'entry-2',
        foodId: yogurt.id,
        date: '2026-06-11',
        mealType: 'breakfast',
        quantityG: 100,
        createdAt: '2026-06-11T08:00:00.000Z',
      },
      {
        id: 'entry-3',
        foodId: oats.id,
        date: '2026-06-12',
        mealType: 'breakfast',
        quantityG: 100,
        createdAt: '2026-06-12T08:00:00.000Z',
      },
    ]);
    const result = foodStore.getFrequentAndRecentFoods([oats, yogurt], usageStats);

    expect(result.recentFoods.map((item) => item.id)).toEqual(['oats', 'yogurt']);
    expect(result.frequentFoods.map((item) => item.id)).toEqual(['oats', 'yogurt']);
    expect(usageStats.get('oats')).toEqual({
      useCount: 2,
      lastUsed: '2026-06-12T08:00:00.000Z',
    });
  });

  it('excludes hidden foods from recent results without removing frequent usage', () => {
    const foodStore = require('../foodStore') as typeof import('../foodStore');
    const oats = { ...food('user'), id: 'oats', name: 'Oats' };
    const yogurt = { ...food('user'), id: 'yogurt', name: 'Yogurt' };
    const usageStats = new Map([
      [oats.id, { useCount: 3, lastUsed: '2026-06-12T08:00:00.000Z' }],
      [yogurt.id, { useCount: 1, lastUsed: '2026-06-11T08:00:00.000Z' }],
    ]);

    const result = foodStore.getFrequentAndRecentFoods([oats, yogurt], usageStats, [oats.id]);

    expect(result.recentFoods.map((item) => item.id)).toEqual(['yogurt']);
    expect(result.frequentFoods.map((item) => item.id)).toEqual(['oats', 'yogurt']);
  });
});
