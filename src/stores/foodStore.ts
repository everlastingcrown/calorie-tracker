import { create } from 'zustand';
import { Platform } from 'react-native';
import { FoodRepository } from '@/db/repositories/FoodRepository';
import { getDatabase } from '@/db/database';
import {
  addWebFood,
  findAllWebFoods,
  findAllWebFoodsIncludingQuickAdd,
  removeWebFood,
  updateWebFood,
} from '@/stores/webFoods';
import { findAllWebEntries } from '@/stores/webDiaryEntries';
import type { DiaryEntry, Food } from '@/types';
import { computeKeywordRelevance, rankFoods, type FoodUsageStat } from '@/utils/searchRanking';

interface FoodState {
  foods: Food[];
  allFoods: Food[];
  frequentFoods: Food[];
  recentFoods: Food[];
  usageStats: Map<string, FoodUsageStat>;
  loadFoods: () => void;
  searchFoods: (query: string, limit?: number, offset?: number) => Food[];
  addFood: (food: Food) => void;
  updateFood: (food: Food) => void;
  removeFood: (id: string) => void;
  loadFrequentAndRecent: () => void;
}

export function getFoodUsageStats(entries: DiaryEntry[]): Map<string, FoodUsageStat> {
  const stats = new Map<string, FoodUsageStat>();
  for (const entry of entries) {
    const current = stats.get(entry.foodId);
    stats.set(entry.foodId, {
      useCount: (current?.useCount ?? 0) + 1,
      lastUsed:
        !current?.lastUsed || entry.createdAt > current.lastUsed
          ? entry.createdAt
          : current.lastUsed,
    });
  }
  return stats;
}

export function getFrequentAndRecentFoods(
  foods: Food[],
  usageStats: Map<string, FoodUsageStat>
): { frequentFoods: Food[]; recentFoods: Food[] } {
  const foodsById = new Map(foods.map((food) => [food.id, food]));
  const usedFoods = [...usageStats.entries()]
    .flatMap(([foodId, stat]) => {
      const food = foodsById.get(foodId);
      return food ? [{ food, stat }] : [];
    })
    .sort((a, b) => (b.stat.lastUsed ?? '').localeCompare(a.stat.lastUsed ?? ''));

  return {
    recentFoods: usedFoods.slice(0, 5).map(({ food }) => food),
    frequentFoods: [...usedFoods]
      .sort((a, b) => b.stat.useCount - a.stat.useCount)
      .slice(0, 5)
      .map(({ food }) => food),
  };
}

export const useFoodStore = create<FoodState>((set) => ({
  foods: [],
  allFoods: [],
  frequentFoods: [],
  recentFoods: [],
  usageStats: new Map(),
  loadFoods: () => {
    if (Platform.OS === 'web') {
      set({ foods: findAllWebFoods(), allFoods: findAllWebFoodsIncludingQuickAdd() });
      return;
    }
    const repo = new FoodRepository(getDatabase());
    set({ foods: repo.findAll(), allFoods: repo.findAllIncludingQuickAdd() });
  },
  searchFoods: (query, limit = 40, offset = 0) => {
    if (Platform.OS === 'web') {
      const q = query.trim();
      const matches = q
        ? findAllWebFoods().filter((food) => computeKeywordRelevance(food, q) > 0)
        : findAllWebFoods();
      const usageStats = getFoodUsageStats(findAllWebEntries());
      return rankFoods(matches, usageStats, q).slice(offset, offset + limit);
    }
    const repo = new FoodRepository(getDatabase());
    return repo.search(query, limit, offset);
  },
  addFood: (food) => {
    if (Platform.OS !== 'web') {
      const repo = new FoodRepository(getDatabase());
      repo.create(food);
    } else {
      addWebFood(food);
    }
    set((state) => ({
      foods: food.source === 'quick_add' ? state.foods : [...state.foods, food],
      allFoods: [...state.allFoods, food],
    }));
  },
  updateFood: (food) => {
    if (Platform.OS !== 'web') {
      const repo = new FoodRepository(getDatabase());
      repo.update(food);
    } else {
      updateWebFood(food);
    }
    set((state) => ({
      foods: state.foods.map((f) => (f.id === food.id ? food : f)),
      allFoods: state.allFoods.map((f) => (f.id === food.id ? food : f)),
      frequentFoods: state.frequentFoods.map((f) => (f.id === food.id ? food : f)),
      recentFoods: state.recentFoods.map((f) => (f.id === food.id ? food : f)),
    }));
  },
  removeFood: (id) => {
    if (Platform.OS !== 'web') {
      const repo = new FoodRepository(getDatabase());
      repo.delete(id);
    } else {
      removeWebFood(id);
    }
    set((state) => ({
      foods: state.foods.filter((f) => f.id !== id),
      allFoods: state.allFoods.filter((f) => f.id !== id),
      frequentFoods: state.frequentFoods.filter((f) => f.id !== id),
      recentFoods: state.recentFoods.filter((f) => f.id !== id),
    }));
  },
  loadFrequentAndRecent: () => {
    if (Platform.OS === 'web') {
      const usageStats = getFoodUsageStats(findAllWebEntries());
      set({
        ...getFrequentAndRecentFoods(findAllWebFoods(), usageStats),
        usageStats,
      });
      return;
    }
    const repo = new FoodRepository(getDatabase());
    set({
      frequentFoods: repo.findFrequent(),
      recentFoods: repo.findRecent(),
      usageStats: repo.getUsageStats(),
    });
  },
}));
