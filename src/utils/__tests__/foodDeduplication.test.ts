import type { Food } from '@/types';
import {
  findFoodMergeCandidates,
  findSavedFoodMatch,
  foodNameSimilarity,
  mergeDuplicateFoods,
} from '../foodDeduplication';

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

describe('food merge deduplication', () => {
  it('flags near-duplicate names above the similarity threshold', () => {
    const banana = { ...baseFood, id: 'banana', name: 'Banana', barcode: null };
    const rawBanana = {
      ...baseFood,
      id: 'banana-raw',
      name: 'Banana - Raw',
      servingSizeG: 118,
      barcode: null,
    };

    const candidates = findFoodMergeCandidates([banana, rawBanana]);

    expect(foodNameSimilarity(banana.name, rawBanana.name)).toBeGreaterThan(0.9);
    expect(candidates).toEqual([
      {
        foods: [banana, rawBanana],
        similarity: 1,
        reason: 'name-similarity',
      },
    ]);
  });

  it('merges duplicate foods once and keeps the most complete record visible', () => {
    const banana = {
      ...baseFood,
      id: 'banana',
      name: 'Banana',
      barcode: null,
      proteinPer100g: 0,
      countryCode: 'US',
    };
    const bananas = {
      ...baseFood,
      id: 'bananas',
      name: 'Bananas',
      barcode: null,
      proteinPer100g: 1.1,
      brandName: 'Seed',
      countryCode: 'US',
    };

    const merged = mergeDuplicateFoods([banana, bananas]);
    const rerun = mergeDuplicateFoods(merged);

    expect(merged).toEqual([
      expect.objectContaining({
        id: 'bananas',
        proteinPer100g: 1.1,
        mergedSourceFoods: [banana, bananas],
      }),
    ]);
    expect(rerun).toEqual(merged);
  });

  it('keeps manually unmerged foods separate', () => {
    const apple = { ...baseFood, id: 'apple', name: 'Apple', barcode: null };
    const apples = { ...baseFood, id: 'apples', name: 'Apples', barcode: null };

    expect(
      mergeDuplicateFoods([apple, apples], new Set(), {
        overrides: [{ action: 'unmerge', foodIds: ['apple', 'apples'] }],
      })
    ).toEqual([apple, apples]);
  });

  it('does not merge similar names when nutrition is incompatible', () => {
    const milk = { ...baseFood, id: 'milk-1', name: 'Milk', caloriesPer100g: 60, barcode: null };
    const otherMilk = {
      ...baseFood,
      id: 'milk-2',
      name: 'Milks',
      caloriesPer100g: 250,
      barcode: null,
    };

    expect(findFoodMergeCandidates([milk, otherMilk])).toEqual([]);
    expect(mergeDuplicateFoods([milk, otherMilk])).toEqual([milk, otherMilk]);
  });

  it('deduplicates large search windows without pairwise similarity scans', () => {
    const foods = Array.from({ length: 10_000 }, (_, index) => ({
      ...baseFood,
      id: `synthetic-${index}`,
      name: `Synthetic Apple Food ${index}`,
      barcode: null,
    }));
    foods.push({
      ...baseFood,
      id: 'banana',
      name: 'Banana',
      caloriesPer100g: 89,
      barcode: null,
    });
    foods.push({
      ...baseFood,
      id: 'banana-raw',
      name: 'Banana - Raw',
      caloriesPer100g: 90,
      barcode: null,
    });

    const startedAt = performance.now();
    const merged = mergeDuplicateFoods(foods);
    const durationMs = performance.now() - startedAt;

    expect(durationMs).toBeLessThan(500);
    expect(merged).toHaveLength(10_001);
    expect(merged.at(-1)).toEqual(
      expect.objectContaining({
        mergedSourceFoods: [
          expect.objectContaining({ id: 'banana' }),
          expect.objectContaining({ id: 'banana-raw' }),
        ],
      })
    );
  });
});
