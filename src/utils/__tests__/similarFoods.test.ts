import { rankSimilarFoods } from '../similarFoods';
import type { Food } from '@/types';
import type { FoodUsageStat } from '../searchRanking';

function makeFood(id: string, name: string, overrides: Partial<Food> = {}): Food {
  return {
    id,
    name,
    caloriesPer100g: 100,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    servingSizeG: null,
    barcode: null,
    source: 'user',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('rankSimilarFoods', () => {
  it('keeps the selected food available and ranks name variants before unrelated foods', () => {
    const selected = makeFood('selected', 'Greek Yogurt Vanilla', { caloriesPer100g: 95 });
    const variant = makeFood('variant', 'Greek Yogurt Strawberry', { caloriesPer100g: 98 });
    const unrelated = makeFood('unrelated', 'Brown Rice', { caloriesPer100g: 110 });

    const ranked = rankSimilarFoods([unrelated, variant, selected], selected, new Map());

    expect(ranked.map((food) => food.id)).toEqual(['selected', 'variant', 'unrelated']);
  });

  it('prioritizes name similarity over brand and nutrition similarity', () => {
    const selected = makeFood('selected', 'Chocolate Protein Bar', {
      brandName: 'Fuel Co',
      caloriesPer100g: 380,
    });
    const sameBrand = makeFood('same-brand', 'Peanut Protein Bar', {
      brandName: 'Fuel Co',
      caloriesPer100g: 390,
    });
    const genericNameMatch = makeFood('generic', 'Chocolate Protein Bar Mini', {
      caloriesPer100g: 120,
    });

    const ranked = rankSimilarFoods([genericNameMatch, sameBrand], selected, new Map());

    expect(ranked.map((food) => food.id)).toEqual(['generic', 'same-brand']);
  });

  it('uses nutrition similarity after name similarity', () => {
    const selected = makeFood('selected', 'Greek Yogurt Vanilla', { caloriesPer100g: 95 });
    const closerNutrition = makeFood('closer-nutrition', 'Greek Yogurt Vanilla Pot', {
      caloriesPer100g: 97,
    });
    const fartherNutrition = makeFood('farther-nutrition', 'Greek Yogurt Vanilla Cup', {
      caloriesPer100g: 180,
    });

    const ranked = rankSimilarFoods([fartherNutrition, closerNutrition], selected, new Map());

    expect(ranked.map((food) => food.id)).toEqual(['closer-nutrition', 'farther-nutrition']);
  });

  it('uses usage and country as tie breakers for otherwise similar foods', () => {
    const selected = makeFood('selected', 'Apple Slices');
    const local = makeFood('local', 'Apple Wedges', { countryCode: 'AU' });
    const used = makeFood('used', 'Apple Chunks');
    const stats = new Map<string, FoodUsageStat>([
      ['used', { useCount: 3, lastUsed: new Date().toISOString() }],
    ]);

    const ranked = rankSimilarFoods([used, local], selected, stats, 'AU');

    expect(ranked.map((food) => food.id)).toEqual(['local', 'used']);
  });

  it('returns only the requested number of top similar foods', () => {
    const selected = makeFood('selected', 'Greek Yogurt Vanilla', { caloriesPer100g: 95 });
    const closeVariant = makeFood('close', 'Greek Yogurt Alternative', { caloriesPer100g: 96 });
    const farVariant = makeFood('far', 'Greek Yogurt Alternative', { caloriesPer100g: 240 });
    const unrelated = makeFood('unrelated', 'Brown Rice', { caloriesPer100g: 110 });

    const ranked = rankSimilarFoods(
      [unrelated, farVariant, closeVariant, selected],
      selected,
      new Map(),
      null,
      { limit: 2 }
    );

    expect(ranked.map((food) => food.id)).toEqual(['selected', 'close']);
  });

  it('keeps limited ranking focused when the library contains many unrelated foods', () => {
    const selected = makeFood('selected', 'Greek Yogurt Vanilla', { caloriesPer100g: 95 });
    const sameBrand = makeFood('same-brand', 'Berry Yogurt', {
      brandName: 'Dairy Co',
      caloriesPer100g: 98,
    });
    const unrelatedFoods = Array.from({ length: 200 }, (_, index) =>
      makeFood(`unrelated-${index}`, `Meal Replacement ${index}`, { caloriesPer100g: 1000 })
    );

    const ranked = rankSimilarFoods(
      [...unrelatedFoods, sameBrand, selected],
      { ...selected, brandName: 'Dairy Co' },
      new Map(),
      null,
      { limit: 4 }
    );

    expect(ranked.map((food) => food.id)).toEqual(['selected', 'same-brand']);
  });
});
