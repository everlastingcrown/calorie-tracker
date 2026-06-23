import type { Food } from '@/types';
import {
  foodLibraryCategoryForFood,
  foodMatchesLibraryFilters,
  sortLibraryFoods,
} from '../libraryFoodFilters';

function food(overrides: Partial<Food> & Pick<Food, 'id' | 'name'>): Food {
  return {
    caloriesPer100g: 100,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    servingSizeG: 100,
    barcode: null,
    source: 'user',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('library food filters', () => {
  it('infers common food library categories from searchable food text', () => {
    expect(foodLibraryCategoryForFood(food({ id: 'banana', name: 'Banana slices' }))).toBe(
      'Fruits'
    );
    expect(foodLibraryCategoryForFood(food({ id: 'chicken', name: 'Chicken breast' }))).toBe(
      'Meat'
    );
    expect(foodLibraryCategoryForFood(food({ id: 'rice', name: 'Brown rice' }))).toBe('Grains');
  });

  it('combines category and source filters', () => {
    const bundledChicken = food({ id: 'bundled-chicken', name: 'Chicken breast', source: 'usda' });
    const offChicken = food({
      id: 'off-chicken',
      name: 'Chicken sandwich',
      source: 'openfoodfacts',
    });
    const bundledApple = food({ id: 'apple', name: 'Apple', source: 'ausnut' });

    expect(foodMatchesLibraryFilters(bundledChicken, 'Meat', 'bundled')).toBe(true);
    expect(foodMatchesLibraryFilters(offChicken, 'Meat', 'bundled')).toBe(false);
    expect(foodMatchesLibraryFilters(offChicken, 'Meat', 'openfoodfacts')).toBe(true);
    expect(foodMatchesLibraryFilters(bundledApple, 'Meat', 'all')).toBe(false);
  });

  it('sorts library foods by name, calories, and recent usage', () => {
    const oats = food({ id: 'oats', name: 'Oats', caloriesPer100g: 390 });
    const apple = food({ id: 'apple', name: 'Apple', caloriesPer100g: 52 });
    const yogurt = food({ id: 'yogurt', name: 'Yogurt', caloriesPer100g: 61 });
    const usageStats = new Map([
      ['oats', { useCount: 1, lastUsed: '2026-01-01T00:00:00.000Z' }],
      ['yogurt', { useCount: 1, lastUsed: '2026-01-03T00:00:00.000Z' }],
    ]);

    expect(
      sortLibraryFoods([oats, apple, yogurt], 'best', usageStats).map((item) => item.id)
    ).toEqual(['oats', 'apple', 'yogurt']);
    expect(
      sortLibraryFoods([oats, apple, yogurt], 'name', usageStats).map((item) => item.id)
    ).toEqual(['apple', 'oats', 'yogurt']);
    expect(
      sortLibraryFoods([oats, apple, yogurt], 'calories', usageStats).map((item) => item.id)
    ).toEqual(['apple', 'yogurt', 'oats']);
    expect(
      sortLibraryFoods([oats, apple, yogurt], 'recent', usageStats).map((item) => item.id)
    ).toEqual(['yogurt', 'oats', 'apple']);
  });
});
