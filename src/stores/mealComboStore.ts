import { create } from 'zustand';
import { createMealComboStorage } from '@/stores/storageRepositories';
import type { MealCombo, MealComboItem, ServingUnit } from '@/types';

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

interface MealComboState {
  combos: MealCombo[];
  comboItems: MealComboItem[];
  loadCombos: () => void;
  createCombo: (name: string, items: MealComboItemInput[]) => string;
  updateCombo: (id: string, name: string, items: MealComboItemInput[]) => void;
  deleteCombo: (id: string) => void;
}

interface MealComboItemInput {
  foodId: string;
  quantityG: number;
  servingQuantity?: number | null;
  servingUnit?: ServingUnit | null;
}

const mealComboStorage = createMealComboStorage();

export const useMealComboStore = create<MealComboState>((set) => ({
  combos: [],
  comboItems: [],

  loadCombos: () => {
    set({ combos: mealComboStorage.findAll(), comboItems: mealComboStorage.findAllItems() });
  },

  createCombo: (name, items) => {
    const now = new Date().toISOString();
    const comboId = generateId();
    const combo: MealCombo = { id: comboId, name, createdAt: now, updatedAt: now };
    const comboItems: MealComboItem[] = items.map((item, index) => ({
      id: generateId(),
      comboId,
      foodId: item.foodId,
      quantityG: item.quantityG,
      servingQuantity: item.servingQuantity ?? null,
      servingUnit: item.servingUnit ?? null,
      sortOrder: index,
    }));

    mealComboStorage.create(combo, comboItems);

    set((state) => ({
      combos: [...state.combos, combo].sort((a, b) => a.name.localeCompare(b.name)),
      comboItems: [...state.comboItems, ...comboItems],
    }));

    return comboId;
  },

  updateCombo: (id, name, items) => {
    const now = new Date().toISOString();
    const newItems: MealComboItem[] = items.map((item, index) => ({
      id: generateId(),
      comboId: id,
      foodId: item.foodId,
      quantityG: item.quantityG,
      servingQuantity: item.servingQuantity ?? null,
      servingUnit: item.servingUnit ?? null,
      sortOrder: index,
    }));

    mealComboStorage.update(id, name, now, newItems);

    set((state) => ({
      combos: state.combos
        .map((c) => (c.id === id ? { ...c, name, updatedAt: now } : c))
        .sort((a, b) => a.name.localeCompare(b.name)),
      comboItems: [...state.comboItems.filter((item) => item.comboId !== id), ...newItems],
    }));
  },

  deleteCombo: (id) => {
    mealComboStorage.delete(id);
    set((state) => ({
      combos: state.combos.filter((c) => c.id !== id),
      comboItems: state.comboItems.filter((item) => item.comboId !== id),
    }));
  },
}));
