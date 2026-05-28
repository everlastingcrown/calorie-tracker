import { bundledFoodSeed } from './bundledFoodSeed';

const commonFoodSeed = bundledFoodSeed.filter((food) => food.id.startsWith('usda-common-'));

describe('bundledFoodSeed', () => {
  it('includes at least 50 curated common foods for offline search', () => {
    expect(commonFoodSeed.length).toBeGreaterThanOrEqual(50);
  });

  it('keeps required nutrition and serving fields populated for curated common foods', () => {
    for (const food of commonFoodSeed) {
      expect(food.name).toEqual(expect.any(String));
      expect(food.name.length).toBeGreaterThan(0);
      expect(food.caloriesPer100g).toBeGreaterThan(0);
      expect(food.proteinPer100g).toBeGreaterThanOrEqual(0);
      expect(food.carbsPer100g).toBeGreaterThanOrEqual(0);
      expect(food.fatPer100g).toBeGreaterThanOrEqual(0);
      expect(food.servingSizeG).not.toBeNull();
      expect(food.servingSizeG).toBeGreaterThan(0);
    }
  });

  it('spans breakfast, lunch, dinner, and snack use cases', () => {
    const names = new Set(commonFoodSeed.map((food) => food.name));

    expect(names.has('Oatmeal, cooked')).toBe(true);
    expect(names.has('Turkey sandwich')).toBe(true);
    expect(names.has('Salmon, baked')).toBe(true);
    expect(names.has('Almonds')).toBe(true);
  });

  it('does not duplicate food ids', () => {
    const ids = bundledFoodSeed.map((food) => food.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
