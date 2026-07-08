import type { Food } from '@/types';
import { buildQuickAddFoods } from '../quickAddFoods';

function food(id: string, source: Food['source'] = 'user'): Food {
  return {
    id,
    name: id,
    caloriesPer100g: 100,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    servingSizeG: 100,
    barcode: null,
    source,
    createdAt: '2026-06-01T00:00:00.000Z',
  };
}

describe('buildQuickAddFoods', () => {
  it('puts favorites first, then foods used in the last 7 days', () => {
    const foods = [food('recent'), food('favorite'), food('stale'), food('quick', 'quick_add')];
    const usageStats = new Map([
      ['recent', { useCount: 1, lastUsed: '2026-07-07T08:00:00.000Z' }],
      ['favorite', { useCount: 1, lastUsed: '2026-07-06T08:00:00.000Z' }],
      ['stale', { useCount: 1, lastUsed: '2026-06-20T08:00:00.000Z' }],
      ['quick', { useCount: 1, lastUsed: '2026-07-07T08:00:00.000Z' }],
    ]);

    expect(
      buildQuickAddFoods({
        foods,
        usageStats,
        favoriteFoodIds: ['favorite'],
        now: new Date('2026-07-08T12:00:00.000Z'),
      }).map((item) => item.id)
    ).toEqual(['favorite', 'recent']);
  });

  it('caps the strip at 10 items without duplicating favorite recent foods', () => {
    const foods = Array.from({ length: 12 }, (_, index) => food(`food-${index}`));
    const usageStats = new Map(
      foods.map((item, index) => [
        item.id,
        { useCount: 1, lastUsed: `2026-07-07T${String(index).padStart(2, '0')}:00:00.000Z` },
      ])
    );

    const result = buildQuickAddFoods({
      foods,
      usageStats,
      favoriteFoodIds: ['food-3', 'food-2'],
      now: new Date('2026-07-08T12:00:00.000Z'),
    });

    expect(result).toHaveLength(10);
    expect(result.map((item) => item.id).slice(0, 2)).toEqual(['food-3', 'food-2']);
    expect(new Set(result.map((item) => item.id)).size).toBe(10);
  });
});
