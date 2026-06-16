import { brandedFoodDisplayBrand } from '../foodBrand';
import type { Food } from '@/types';

function food(overrides: Partial<Food>): Food {
  return {
    id: 'food-1',
    name: 'Test Cereal',
    caloriesPer100g: 100,
    proteinPer100g: 2,
    carbsPer100g: 20,
    fatPer100g: 1,
    servingSizeG: 100,
    barcode: null,
    source: 'branded_database',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('brandedFoodDisplayBrand', () => {
  it('returns the trimmed brand for branded database foods', () => {
    expect(brandedFoodDisplayBrand(food({ brandName: '  Sample Brand  ' }))).toBe('Sample Brand');
  });

  it('hides empty and missing branded database brands', () => {
    expect(brandedFoodDisplayBrand(food({ brandName: '   ' }))).toBeNull();
    expect(brandedFoodDisplayBrand(food({ brandName: null }))).toBeNull();
  });

  it('does not show a separate brand field for non-branded sources', () => {
    expect(brandedFoodDisplayBrand(food({ source: 'usda', brandName: 'Sample Brand' }))).toBeNull();
  });
});
