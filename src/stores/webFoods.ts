import { validateFoodNutrition } from '@/utils/foodNutritionValidation';
import type { Food } from '@/types';
import {
  clearWebStorageKeyForTests,
  readWebStorageArray,
  writeWebStorageArray,
} from '@/stores/webStorage';
import { normalizeFoodQuality } from '@/utils/foodQuality';

const STORAGE_KEY = 'foods';

function sortFoodsByName(foods: Food[]): Food[] {
  return [...foods].sort((a, b) => a.name.localeCompare(b.name));
}

function readStoredWebFoods(): Food[] {
  return readWebStorageArray<Food>(STORAGE_KEY).map((food) =>
    food.quality === undefined ? food : { ...food, quality: normalizeFoodQuality(food.quality) }
  );
}

export function findAllWebFoods(): Food[] {
  return sortFoodsByName(readStoredWebFoods().filter((food) => food.source !== 'quick_add'));
}

export function findAllWebFoodsIncludingQuickAdd(): Food[] {
  return sortFoodsByName(readStoredWebFoods());
}

export function findWebFoodsByIds(ids: string[]): Food[] {
  const idSet = new Set(ids);
  return sortFoodsByName(readStoredWebFoods().filter((food) => idSet.has(food.id)));
}

export function findWebFoodByBarcode(barcode: string): Food | null {
  const code = barcode.replace(/\D/g, '');
  if (!code) return null;

  return (
    readStoredWebFoods().find(
      (food) => food.source !== 'quick_add' && food.barcode?.replace(/\D/g, '') === code
    ) ?? null
  );
}

export function addWebFood(food: Food): void {
  validateFoodNutrition(food);
  const byId = new Map(readStoredWebFoods().map((storedFood) => [storedFood.id, storedFood]));
  byId.set(food.id, food);
  writeWebStorageArray(STORAGE_KEY, sortFoodsByName([...byId.values()]));
}

export function updateWebFood(food: Food): void {
  validateFoodNutrition(food);
  const storedFoods = readStoredWebFoods();
  const nextFoods = storedFoods.some((storedFood) => storedFood.id === food.id)
    ? storedFoods.map((storedFood) => (storedFood.id === food.id ? food : storedFood))
    : [...storedFoods, food];
  writeWebStorageArray(STORAGE_KEY, sortFoodsByName(nextFoods));
}

export function removeWebFood(id: string): void {
  const referenced = ['diary-entries', 'meal-combo-items'].some((key) =>
    readWebStorageArray<{ foodId: string }>(key).some((entry) => entry.foodId === id)
  );
  if (referenced) throw new Error('Food is used by diary entries or saved meals.');
  writeWebStorageArray(
    STORAGE_KEY,
    readStoredWebFoods().filter((food) => food.id !== id)
  );
}

export function replaceWebBundledFoods(foods: Food[]): void {
  const bundledSources = new Set(['usda', 'afcd', 'ausnut']);
  const referencedFoodIds = new Set([
    ...readWebStorageArray<{ foodId: string }>('diary-entries').map((entry) => entry.foodId),
    ...readWebStorageArray<{ foodId: string }>('meal-combo-items').map((item) => item.foodId),
  ]);
  const retained = readStoredWebFoods().filter(
    (food) => !bundledSources.has(food.source) || referencedFoodIds.has(food.id)
  );
  const byId = new Map(retained.map((food) => [food.id, food]));
  for (const food of foods) byId.set(food.id, food);
  writeWebStorageArray(STORAGE_KEY, sortFoodsByName([...byId.values()]));
}

export function clearWebFoodsForTests(): void {
  clearWebStorageKeyForTests(STORAGE_KEY);
}
