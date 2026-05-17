import type { Food } from '@/types';
import { findSavedFoodMatch } from '../foodDeduplication';

const baseFood: Food = {
  id: 'source-apple',
  name: 'Apple',
  caloriesPer100g: 52,
  proteinPer100g: 0.3,
  carbsPer100g: 14,
  fatPer100g: 0.2,
  servingSizeG: 100,
  barcode: '012345678905',
  source: 'openfoodfacts',
  createdAt: '2026-05-17T00:00:00.000Z',
};

describe('findSavedFoodMatch', () => {
  it('matches a saved food by id', () => {
    const savedFood = { ...baseFood, name: 'Saved Apple' };

    expect(findSavedFoodMatch(baseFood, [savedFood])).toBe(savedFood);
  });

  it('matches a saved food by barcode when ids differ', () => {
    const savedFood = {
      ...baseFood,
      id: 'local-apple',
      source: 'user' as const,
    };

    expect(findSavedFoodMatch(baseFood, [savedFood])).toBe(savedFood);
  });

  it('does not match empty barcodes across different ids', () => {
    const sourceFood = { ...baseFood, barcode: null };
    const savedFood = { ...baseFood, id: 'local-apple', barcode: null };

    expect(findSavedFoodMatch(sourceFood, [savedFood])).toBeNull();
  });
});
