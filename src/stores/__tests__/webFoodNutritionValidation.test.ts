import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';
import { addWebFood, updateWebFood, findAllWebFoods, clearWebFoodsForTests } from '../webFoods';
import type { Food } from '@/types';

const food: Food = {
  id: 'new-food',
  name: 'New food',
  caloriesPer100g: 100,
  proteinPer100g: 2,
  carbsPer100g: 3,
  fatPer100g: 4,
  servingSizeG: 100,
  barcode: null,
  source: 'user',
  createdAt: '2026-10-05T00:00:00.000Z',
};
beforeEach(() => {
  installMockLocalStorage();
  clearWebFoodsForTests();
});
it.each([addWebFood, updateWebFood])('rejects invalid writes without altering storage', (write) => {
  addWebFood(food);
  for (const field of ['caloriesPer100g', 'proteinPer100g', 'carbsPer100g', 'fatPer100g']) {
    for (const value of [-1, NaN, Infinity, null]) {
      expect(() => write({ ...food, [field]: value })).toThrow();
      expect(findAllWebFoods()).toEqual([food]);
    }
  }
});
