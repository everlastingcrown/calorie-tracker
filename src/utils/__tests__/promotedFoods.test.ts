import { promotedRecentAndFrequentFoods } from '../promotedFoods';
import type { Food } from '@/types';

function food(id: string): Food {
  return {
    id,
    name: id,
    caloriesPer100g: 100,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    servingSizeG: 100,
    barcode: null,
    source: 'user',
    createdAt: '2026-06-01T00:00:00.000Z',
  };
}

describe('promotedRecentAndFrequentFoods', () => {
  it('keeps recent foods first and appends frequent foods without duplicates', () => {
    const recent = [food('most-recent'), food('also-frequent')];
    const frequent = [food('also-frequent'), food('most-used')];

    expect(promotedRecentAndFrequentFoods(recent, frequent).map((item) => item.id)).toEqual([
      'most-recent',
      'also-frequent',
      'most-used',
    ]);
  });

  it('excludes quick-add foods from promoted search suggestions', () => {
    const quickAdd = { ...food('quick-add'), source: 'quick_add' as const };
    const recent = [quickAdd, food('recent-food')];
    const frequent = [food('frequent-food'), quickAdd];

    expect(promotedRecentAndFrequentFoods(recent, frequent).map((item) => item.id)).toEqual([
      'recent-food',
      'frequent-food',
    ]);
  });
});
