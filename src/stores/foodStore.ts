import { create } from 'zustand';
import { Platform } from 'react-native';
import { FoodRepository } from '@/db/repositories/FoodRepository';
import { getDatabase } from '@/db/database';
import type { Food } from '@/types';
import type { FoodUsageStat } from '@/utils/searchRanking';

interface FoodState {
  foods: Food[];
  frequentFoods: Food[];
  recentFoods: Food[];
  usageStats: Map<string, FoodUsageStat>;
  loadFoods: () => void;
  addFood: (food: Food) => void;
  updateFood: (food: Food) => void;
  removeFood: (id: string) => void;
  loadFrequentAndRecent: () => void;
}

export const useFoodStore = create<FoodState>((set) => ({
  foods: [],
  frequentFoods: [],
  recentFoods: [],
  usageStats: new Map(),
  loadFoods: () => {
    if (Platform.OS === 'web') return;
    const repo = new FoodRepository(getDatabase());
    set({ foods: repo.findAll() });
  },
  addFood: (food) => {
    if (Platform.OS !== 'web') {
      const repo = new FoodRepository(getDatabase());
      repo.create(food);
    }
    set((state) => ({ foods: [...state.foods, food] }));
  },
  updateFood: (food) => {
    if (Platform.OS !== 'web') {
      const repo = new FoodRepository(getDatabase());
      repo.update(food);
    }
    set((state) => ({
      foods: state.foods.map((f) => (f.id === food.id ? food : f)),
      frequentFoods: state.frequentFoods.map((f) => (f.id === food.id ? food : f)),
      recentFoods: state.recentFoods.map((f) => (f.id === food.id ? food : f)),
    }));
  },
  removeFood: (id) => {
    if (Platform.OS !== 'web') {
      const repo = new FoodRepository(getDatabase());
      repo.delete(id);
    }
    set((state) => ({
      foods: state.foods.filter((f) => f.id !== id),
      frequentFoods: state.frequentFoods.filter((f) => f.id !== id),
      recentFoods: state.recentFoods.filter((f) => f.id !== id),
    }));
  },
  loadFrequentAndRecent: () => {
    if (Platform.OS === 'web') return;
    const repo = new FoodRepository(getDatabase());
    set({
      frequentFoods: repo.findFrequent(),
      recentFoods: repo.findRecent(),
      usageStats: repo.getUsageStats(),
    });
  },
}));
