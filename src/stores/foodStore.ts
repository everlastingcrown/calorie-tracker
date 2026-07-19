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
  loadFoodsByIds: (ids: string[]) => void;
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

function listsForUsage(
  foods: Food[],
  usageStats: Map<string, FoodUsageStat>,
  hiddenRecentFoodIds: string[] = []
) {
  return getFrequentAndRecentFoods(
    foods.filter((food) => food.source !== 'quick_add'),
    usageStats,
    hiddenRecentFoodIds
  );
}

function mergeFoodCache(currentFoods: Food[], loadedFoods: Food[]): Food[] {
  const foodsById = new Map(currentFoods.map((food) => [food.id, food]));
  for (const food of loadedFoods) foodsById.set(food.id, food);
  return [...foodsById.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const useFoodStore = create<FoodState>((set, get) => ({
  foods: [],
  allFoods: [],
  frequentFoods: [],
  recentFoods: [],
  hiddenRecentFoodIds: [],
  usageStats: new Map(),
  loadFoods: () => {
    set({ foods: foodStorage.findAll(), allFoods: foodStorage.findAllIncludingQuickAdd() });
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
      foods: state.foods.map((f) => (f.id === food.id ? food : f)),
      allFoods: state.allFoods.map((f) => (f.id === food.id ? food : f)),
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
    set((state) => {
      const usageStats = new Map(state.usageStats);
      if (nextStat) {
        usageStats.set(foodId, nextStat);
      } else {
        usageStats.delete(foodId);
      }
      const allFoods = mergeFoodCache(state.allFoods, loadedFoods);
      const { frequentFoods, recentFoods } = listsForUsage(
        allFoods,
        usageStats,
        state.hiddenRecentFoodIds
      );
      return {
        foods: allFoods.filter((food) => food.source !== 'quick_add'),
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
