import { create } from 'zustand';
import { Platform } from 'react-native';
import { MealComboRepository } from '@/db/repositories/MealComboRepository';
import { getDatabase } from '@/db/database';
import {
  addWebMealCombo,
  findAllWebMealComboItems,
  findAllWebMealCombos,
  removeWebMealCombo,
  updateWebMealCombo,
} from '@/stores/webMealCombos';
import type { MealCombo, MealComboItem } from '@/types';

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

interface MealComboState {
  combos: MealCombo[];
  comboItems: MealComboItem[];
  loadCombos: () => void;
  createCombo: (name: string, items: { foodId: string; quantityG: number }[]) => string;
  updateCombo: (id: string, name: string, items: { foodId: string; quantityG: number }[]) => void;
  deleteCombo: (id: string) => void;
}

export const useMealComboStore = create<MealComboState>((set, get) => ({
  combos: [],
  comboItems: [],

  loadCombos: () => {
    if (Platform.OS === 'web') {
      set({
        combos: findAllWebMealCombos(),
        comboItems: findAllWebMealComboItems(),
      });
      return;
    }
    const repo = new MealComboRepository(getDatabase());
    set({ combos: repo.findAll(), comboItems: repo.findAllItems() });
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
      sortOrder: index,
    }));

    if (Platform.OS !== 'web') {
      const repo = new MealComboRepository(getDatabase());
      repo.create(combo);
      for (const item of comboItems) repo.addItem(item);
    } else {
      addWebMealCombo(combo, comboItems);
    }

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
      sortOrder: index,
    }));

    if (Platform.OS !== 'web') {
      const repo = new MealComboRepository(getDatabase());
      repo.update(id, name, now);
      repo.replaceItems(
        id,
        newItems.map(({ comboId: _c, ...rest }) => rest)
      );
    } else {
      updateWebMealCombo(id, name, now, newItems);
    }

    set((state) => ({
      combos: state.combos
        .map((c) => (c.id === id ? { ...c, name, updatedAt: now } : c))
        .sort((a, b) => a.name.localeCompare(b.name)),
      comboItems: [...state.comboItems.filter((item) => item.comboId !== id), ...newItems],
    }));
  },

  deleteCombo: (id) => {
    if (Platform.OS !== 'web') {
      const repo = new MealComboRepository(getDatabase());
      repo.delete(id);
    } else {
      removeWebMealCombo(id);
    }
    set((state) => ({
      combos: state.combos.filter((c) => c.id !== id),
      comboItems: state.comboItems.filter((item) => item.comboId !== id),
    }));
  },
}));
