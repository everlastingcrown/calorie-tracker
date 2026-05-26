import type { Food } from '@/types';
import {
  clearWebStorageKeyForTests,
  readWebStorageArray,
  writeWebStorageArray,
} from '@/stores/webStorage';

const STORAGE_KEY = 'foods';

function sortFoodsByName(foods: Food[]): Food[] {
  return [...foods].sort((a, b) => a.name.localeCompare(b.name));
}

export function findAllWebFoods(): Food[] {
  return sortFoodsByName(
    readWebStorageArray<Food>(STORAGE_KEY).filter((food) => food.source !== 'quick_add')
  );
}

export function findAllWebFoodsIncludingQuickAdd(): Food[] {
  return sortFoodsByName(readWebStorageArray<Food>(STORAGE_KEY));
}

export function addWebFood(food: Food): void {
  writeWebStorageArray(STORAGE_KEY, sortFoodsByName([...findAllWebFoodsIncludingQuickAdd(), food]));
}

export function updateWebFood(food: Food): void {
  writeWebStorageArray(
    STORAGE_KEY,
    sortFoodsByName(findAllWebFoodsIncludingQuickAdd().map((f) => (f.id === food.id ? food : f)))
  );
}

export function removeWebFood(id: string): void {
  writeWebStorageArray(
    STORAGE_KEY,
    findAllWebFoodsIncludingQuickAdd().filter((food) => food.id !== id)
  );
}

export function clearWebFoodsForTests(): void {
  clearWebStorageKeyForTests(STORAGE_KEY);
}
