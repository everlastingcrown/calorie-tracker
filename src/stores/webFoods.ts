import type { Food } from '@/types';
import { bundledFoodSeed } from '@/data/foodSeed';
import {
  clearWebStorageKeyForTests,
  readWebStorageArray,
  writeWebStorageArray,
} from '@/stores/webStorage';

const STORAGE_KEY = 'foods';

function sortFoodsByName(foods: Food[]): Food[] {
  return [...foods].sort((a, b) => a.name.localeCompare(b.name));
}

function readStoredWebFoods(): Food[] {
  return readWebStorageArray<Food>(STORAGE_KEY);
}

function withBundledSeedFoods(storedFoods: Food[]): Food[] {
  const byId = new Map<string, Food>();
  for (const food of bundledFoodSeed) byId.set(food.id, food);
  for (const food of storedFoods) byId.set(food.id, food);
  return [...byId.values()];
}

export function findAllWebFoods(): Food[] {
  return sortFoodsByName(
    withBundledSeedFoods(readStoredWebFoods()).filter((food) => food.source !== 'quick_add')
  );
}

export function findAllWebFoodsIncludingQuickAdd(): Food[] {
  return sortFoodsByName(withBundledSeedFoods(readStoredWebFoods()));
}

export function addWebFood(food: Food): void {
  const byId = new Map(readStoredWebFoods().map((storedFood) => [storedFood.id, storedFood]));
  byId.set(food.id, food);
  writeWebStorageArray(STORAGE_KEY, sortFoodsByName([...byId.values()]));
}

export function updateWebFood(food: Food): void {
  const storedFoods = readStoredWebFoods();
  const nextFoods = storedFoods.some((storedFood) => storedFood.id === food.id)
    ? storedFoods.map((storedFood) => (storedFood.id === food.id ? food : storedFood))
    : [...storedFoods, food];
  writeWebStorageArray(STORAGE_KEY, sortFoodsByName(nextFoods));
}

export function removeWebFood(id: string): void {
  writeWebStorageArray(
    STORAGE_KEY,
    readStoredWebFoods().filter((food) => food.id !== id)
  );
}

export function clearWebFoodsForTests(): void {
  clearWebStorageKeyForTests(STORAGE_KEY);
}
