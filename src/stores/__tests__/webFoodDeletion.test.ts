import { addWebFood, findWebFoodsByIds, removeWebFood } from '../webFoods';
import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';
import { writeWebStorageArray } from '../webStorage';
import type { Food } from '@/types';

const food: Food = {
  id: 'custom',
  name: 'Oats',
  source: 'user',
  caloriesPer100g: 200,
  proteinPer100g: null,
  carbsPer100g: null,
  fatPer100g: null,
  servingSizeG: 50,
  barcode: null,
  createdAt: '2026-10-04',
};
beforeEach(() => {
  installMockLocalStorage();
  globalThis.localStorage.clear();
  addWebFood(food);
});
it.each(['diary-entries', 'meal-combo-items'])('preserves foods referenced by %s', (key) => {
  writeWebStorageArray(key, [{ foodId: food.id }]);
  expect(() => removeWebFood(food.id)).toThrow(/used by diary entries or saved meals/);
  expect(findWebFoodsByIds([food.id])).toEqual([food]);
});
it('deletes unreferenced foods', () => {
  removeWebFood(food.id);
  expect(findWebFoodsByIds([food.id])).toEqual([]);
});
