import { bundledFoodSeed } from './foodSeed';

describe('bundledFoodSeed', () => {
  it('includes a generated generic food seed for offline search', () => {
    expect(bundledFoodSeed.length).toBeGreaterThanOrEqual(1000);
  });

  it('keeps required nutrition fields populated for generated seed foods', () => {
    for (const food of bundledFoodSeed) {
      expect(food.name).toEqual(expect.any(String));
      expect(food.name.length).toBeGreaterThan(0);
      expect(food.caloriesPer100g).toBeGreaterThanOrEqual(0);
      expect(food.proteinPer100g).toBeGreaterThanOrEqual(0);
      expect(food.carbsPer100g).toBeGreaterThanOrEqual(0);
      expect(food.fatPer100g).toBeGreaterThanOrEqual(0);
    }
  });

  it('spans USDA and Australian reference sources', () => {
    const sources = new Set(bundledFoodSeed.map((food) => food.source));

    expect(sources.has('usda')).toBe(true);
    expect(sources.has('afcd')).toBe(true);
  });

  it('adds country codes for generated seed foods based on their reference source', () => {
    const usdaFood = bundledFoodSeed.find((food) => food.source === 'usda');
    const australianFood = bundledFoodSeed.find(
      (food) => food.source === 'afcd' || food.source === 'ausnut'
    );

    expect(usdaFood?.countryCode).toBe('US');
    expect(australianFood?.countryCode).toBe('AU');
  });

  it('populates quality and confidence for every source serving', () => {
    const servingSizes = bundledFoodSeed.flatMap((food) => food.servingSizes ?? []);

    expect(servingSizes.length).toBeGreaterThan(0);
    for (const serving of servingSizes) {
      expect(['high', 'medium', 'low']).toContain(serving.quality);
      expect(serving.confidence).toBeGreaterThanOrEqual(0);
      expect(serving.confidence).toBeLessThanOrEqual(1);
    }
  });

  it('does not duplicate food ids', () => {
    const ids = bundledFoodSeed.map((food) => food.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
