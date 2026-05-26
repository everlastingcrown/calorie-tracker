import type { MealCombo, MealComboItem } from '@/types';
import {
  clearWebStorageKeyForTests,
  readWebStorageArray,
  writeWebStorageArray,
} from '@/stores/webStorage';

const COMBOS_STORAGE_KEY = 'meal-combos';
const COMBO_ITEMS_STORAGE_KEY = 'meal-combo-items';

function sortCombos(combos: MealCombo[]): MealCombo[] {
  return [...combos].sort((a, b) => a.name.localeCompare(b.name));
}

function sortComboItems(items: MealComboItem[]): MealComboItem[] {
  return [...items].sort((a, b) => a.comboId.localeCompare(b.comboId) || a.sortOrder - b.sortOrder);
}

export function findAllWebMealCombos(): MealCombo[] {
  return sortCombos(readWebStorageArray<MealCombo>(COMBOS_STORAGE_KEY));
}

export function findAllWebMealComboItems(): MealComboItem[] {
  return sortComboItems(readWebStorageArray<MealComboItem>(COMBO_ITEMS_STORAGE_KEY));
}

export function addWebMealCombo(combo: MealCombo, items: MealComboItem[]): void {
  writeWebStorageArray(COMBOS_STORAGE_KEY, sortCombos([...findAllWebMealCombos(), combo]));
  writeWebStorageArray(COMBO_ITEMS_STORAGE_KEY, [...findAllWebMealComboItems(), ...items]);
}

export function updateWebMealCombo(
  id: string,
  name: string,
  updatedAt: string,
  items: MealComboItem[]
): void {
  writeWebStorageArray(
    COMBOS_STORAGE_KEY,
    sortCombos(
      findAllWebMealCombos().map((combo) =>
        combo.id === id ? { ...combo, name, updatedAt } : combo
      )
    )
  );
  writeWebStorageArray(COMBO_ITEMS_STORAGE_KEY, [
    ...findAllWebMealComboItems().filter((item) => item.comboId !== id),
    ...items,
  ]);
}

export function removeWebMealCombo(id: string): void {
  writeWebStorageArray(
    COMBOS_STORAGE_KEY,
    findAllWebMealCombos().filter((combo) => combo.id !== id)
  );
  writeWebStorageArray(
    COMBO_ITEMS_STORAGE_KEY,
    findAllWebMealComboItems().filter((item) => item.comboId !== id)
  );
}

export function clearWebMealCombosForTests(): void {
  clearWebStorageKeyForTests(COMBOS_STORAGE_KEY);
  clearWebStorageKeyForTests(COMBO_ITEMS_STORAGE_KEY);
}
