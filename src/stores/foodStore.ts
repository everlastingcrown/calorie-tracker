import { create } from 'zustand';
import { createFoodStorage, storeStorageTestUtils } from '@/stores/storageRepositories';
import type { DiaryEntry, Food } from '@/types';
import type { FoodUsageStat } from '@/utils/searchRanking';

interface FoodState {
  foods: Food[];
  allFoods: Food[];
  frequentFoods: Food[];
  recentFoods: Food[];
  hiddenRecentFoodIds: string[];
  usageStats: Map<string, FoodUsageStat>;
  loadFoods: () => void;
  findCustomFoods: (limit?: number, offset?: number) => Food[];
  loadFoodsByIds: (ids: string[]) => void;
  reloadCachedFoods: (referencedIds: string[]) => void;
  getFoodsByIds: (ids: string[]) => Food[];
  findFoodByBarcode: (barcode: string) => Food | null;
  searchFoods: (query: string, limit?: number, offset?: number) => Food[];
  addFood: (food: Food) => void;
  updateFood: (food: Food) => void;
  removeFood: (id: string) => void;
  removeFoodFromState: (id: string) => void;
  hideRecentFood: (foodId: string) => void;
  refreshUsageForFood: (foodId: string) => void;
  loadFrequentAndRecent: () => void;
}

export function getFoodUsageStats(entries: DiaryEntry[]): Map<string, FoodUsageStat> {
  return storeStorageTestUtils.getFoodUsageStats(entries);
}

export function getFrequentAndRecentFoods(
  foods: Food[],
  usageStats: Map<string, FoodUsageStat>,
  hiddenRecentFoodIds: string[] = []
): { frequentFoods: Food[]; recentFoods: Food[] } {
  return storeStorageTestUtils.getFrequentAndRecentFoods(foods, usageStats, hiddenRecentFoodIds);
}

const foodStorage = createFoodStorage();

function mergeFoodCache(currentFoods: Food[], loadedFoods: Food[]): Food[] {
  const foodsById = new Map(currentFoods.map((food) => [food.id, food]));
  for (const food of loadedFoods) foodsById.set(food.id, food);
  return [...foodsById.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function upsertCachedFood(currentFoods: Food[], food: Food): Food[] {
  let found = false;
  const nextFoods = currentFoods.map((cached) => {
    if (cached.id !== food.id) return cached;
    found = true;
    return food;
  });
  return found ? nextFoods : [...nextFoods, food];
}

export const useFoodStore = create<FoodState>((set, get) => ({
  foods: [],
  allFoods: [],
  frequentFoods: [],
  recentFoods: [],
  hiddenRecentFoodIds: [],
  usageStats: new Map(),
  findCustomFoods: (limit, offset) => foodStorage.findCustom(limit, offset),
  loadFoods: () => {
    // Branded and bundled rows are searched in bounded repository windows and
    // referenced rows are loaded by id. Hydrating them here would make every
    // subsequent cache mutation scale with the installed dataset size.
    const allFoods = foodStorage.findAllPortable();
    set({
      foods: allFoods.filter((food) => food.source !== 'quick_add'),
      allFoods,
    });
  },
  loadFoodsByIds: (ids) => {
    const loadedFoods = foodStorage.findByIds(ids);
    set((state) => {
      const allFoods = mergeFoodCache(state.allFoods, loadedFoods);
      return {
        allFoods,
        foods: allFoods.filter((food) => food.source !== 'quick_add'),
      };
    });
  },
  reloadCachedFoods: (referencedIds) => {
    // Dataset commits may update or remove rows. Replace the cache from bounded
    // ID lookups so stale nutrition cannot survive and removed rows are evicted.
    const ids = [...new Set([...get().allFoods.map((food) => food.id), ...referencedIds])];
    const allFoods = foodStorage.findByIds(ids);
    set({ allFoods, foods: allFoods.filter((food) => food.source !== 'quick_add') });
  },
  getFoodsByIds: (ids) => foodStorage.findByIds(ids),
  findFoodByBarcode: (barcode) => foodStorage.findByBarcode(barcode),
  searchFoods: (query, limit = 40, offset = 0) => {
    return foodStorage.search(query, limit, offset);
  },
  addFood: (food) => {
    foodStorage.create(food);
    set((state) => ({
      foods: food.source === 'quick_add' ? state.foods : [...state.foods, food],
      allFoods: [...state.allFoods, food],
    }));
  },
  updateFood: (food) => {
    foodStorage.update(food);
    set((state) => ({
      foods: food.source === 'quick_add' ? state.foods : upsertCachedFood(state.foods, food),
      allFoods: upsertCachedFood(state.allFoods, food),
      frequentFoods: state.frequentFoods.map((f) => (f.id === food.id ? food : f)),
      recentFoods: state.recentFoods.map((f) => (f.id === food.id ? food : f)),
    }));
  },
  removeFood: (id) => {
    foodStorage.delete(id);
    set((state) => ({
      foods: state.foods.filter((f) => f.id !== id),
      allFoods: state.allFoods.filter((f) => f.id !== id),
      frequentFoods: state.frequentFoods.filter((f) => f.id !== id),
      recentFoods: state.recentFoods.filter((f) => f.id !== id),
      hiddenRecentFoodIds: state.hiddenRecentFoodIds.filter((foodId) => foodId !== id),
    }));
  },
  removeFoodFromState: (id) => {
    set((state) => ({
      foods: state.foods.filter((f) => f.id !== id),
      allFoods: state.allFoods.filter((f) => f.id !== id),
      frequentFoods: state.frequentFoods.filter((f) => f.id !== id),
      recentFoods: state.recentFoods.filter((f) => f.id !== id),
      hiddenRecentFoodIds: state.hiddenRecentFoodIds.filter((foodId) => foodId !== id),
    }));
  },
  hideRecentFood: (foodId) => {
    const hiddenRecentFoodIds = foodStorage.hideRecentFood(foodId);
    set((state) => ({
      hiddenRecentFoodIds,
      recentFoods: state.recentFoods.filter((food) => food.id !== foodId),
    }));
  },
  refreshUsageForFood: (foodId) => {
    const nextStat = foodStorage.getUsageStat(foodId);
    const loadedFoods = get().allFoods.some((food) => food.id === foodId)
      ? []
      : foodStorage.findByIds([foodId]);
    const frequentFoods = foodStorage.findFrequent();
    const recentFoods = foodStorage.findRecent();
    set((state) => {
      const usageStats = new Map(state.usageStats);
      if (nextStat) {
        usageStats.set(foodId, nextStat);
      } else {
        usageStats.delete(foodId);
      }

      // Diary mutations must not rebuild, sort, or filter the full food library.
      // Native repositories return bounded recent/frequent lists, so this path
      // stays independent of a 100,000+ row library's size.
      const allFoods = loadedFoods.length
        ? mergeFoodCache(state.allFoods, loadedFoods)
        : state.allFoods;
      const foods = loadedFoods.length
        ? mergeFoodCache(
            state.foods,
            loadedFoods.filter((food) => food.source !== 'quick_add')
          )
        : state.foods;
      return {
        foods,
        allFoods,
        usageStats,
        frequentFoods,
        recentFoods,
      };
    });
  },
  loadFrequentAndRecent: () => {
    const usageStats = foodStorage.getUsageStats();
    const hiddenRecentFoodIds = foodStorage.getHiddenRecentFoodIds();
    set({
      frequentFoods: foodStorage.findFrequent(),
      recentFoods: foodStorage.findRecent(),
      hiddenRecentFoodIds,
      usageStats,
    });
  },
}));
