import { Platform } from 'react-native';
import { getDatabase } from '@/db/database';
import {
  FoodRepository,
  type FoodReferenceWindow,
  type FoodReference,
} from '@/db/repositories/FoodRepository';
import { findAllWebEntries } from '@/stores/webDiaryEntries';
import { findAllWebMealCombos, findAllWebMealComboItems } from '@/stores/webMealCombos';

export function findFoodReferences(foodId: string, limit = 5): FoodReferenceWindow {
  if (Platform.OS === 'web') return findWebFoodReferences(foodId, limit);
  return new FoodRepository(getDatabase()).findReferences(foodId, limit);
}

export function findWebFoodReferences(foodId: string, limit = 5): FoodReferenceWindow {
  const mealIds = new Set(
    findAllWebMealComboItems()
      .filter((item) => item.foodId === foodId)
      .map((item) => item.comboId)
  );
  const items: FoodReference[] = [
    ...findAllWebEntries()
      .filter((entry) => entry.foodId === foodId)
      .map((entry) => ({
        kind: 'diary' as const,
        id: entry.id,
        date: entry.date,
        label: `${entry.date} · ${entry.mealType}`,
      })),
    ...findAllWebMealCombos()
      .filter((meal) => mealIds.has(meal.id))
      .map((meal) => ({
        kind: 'meal' as const,
        id: meal.id,
        date: null,
        label: meal.name,
      })),
  ];
  items.sort(
    (a, b) =>
      a.kind.localeCompare(b.kind) ||
      (b.date ?? '').localeCompare(a.date ?? '') ||
      a.label.localeCompare(b.label) ||
      a.id.localeCompare(b.id)
  );
  return { total: items.length, items: items.slice(0, limit) };
}
