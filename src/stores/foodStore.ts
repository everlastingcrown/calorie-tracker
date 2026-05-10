import { create } from "zustand";
import { FoodRepository } from "@/db/repositories/FoodRepository";
import { getDatabase } from "@/db/database";
import type { Food } from "@/types";

interface FoodState {
  foods: Food[];
  loadFoods: () => void;
  addFood: (food: Food) => void;
  removeFood: (id: string) => void;
}

export const useFoodStore = create<FoodState>((set) => ({
  foods: [],
  loadFoods: () => {
    const repo = new FoodRepository(getDatabase());
    set({ foods: repo.findAll() });
  },
  addFood: (food) => {
    const repo = new FoodRepository(getDatabase());
    repo.create(food);
    set((state) => ({ foods: [...state.foods, food] }));
  },
  removeFood: (id) => {
    const repo = new FoodRepository(getDatabase());
    repo.delete(id);
    set((state) => ({ foods: state.foods.filter((f) => f.id !== id) }));
  },
}));
