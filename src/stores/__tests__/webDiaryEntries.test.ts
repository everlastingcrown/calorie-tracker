import {
  addWebDiaryEntry,
  clearWebDiaryEntriesForTests,
  findAllWebEntries,
  findLastWebServingForFood,
  findWebEntriesByDate,
  findWebEntriesByDateRange,
  removeWebDiaryEntry,
  updateWebDiaryEntry,
} from '../webDiaryEntries';
import type { DiaryEntry } from '@/types';
import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';
import {
  addWebFood,
  clearWebFoodsForTests,
  findAllWebFoodsIncludingQuickAdd,
  replaceWebBundledFoods,
} from '../webFoods';
import type { Food } from '@/types';

function entry(id: string, date: string, createdAt: string): DiaryEntry {
  return {
    id,
    foodId: `food-${id}`,
    date,
    mealType: 'lunch',
    quantityG: 100,
    createdAt,
  };
}

function food(id: string, source: Food['source'] = 'quick_add'): Food {
  return {
    id,
    name: source === 'quick_add' ? 'Quick add' : 'Oats',
    caloriesPer100g: 100,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    servingSizeG: 100,
    barcode: null,
    source,
    createdAt: '2026-04-14T12:00:00.000Z',
  };
}

function fixtureFoodIds(): string[] {
  return findAllWebFoodsIncludingQuickAdd()
    .map((currentFood) => currentFood.id)
    .filter((id) => id === 'quick-food' || id === 'library-food');
}

describe('webDiaryEntries', () => {
  beforeEach(() => {
    clearWebDiaryEntriesForTests();
    clearWebFoodsForTests();
  });

  it('returns entries for the selected week from the full web diary source', () => {
    addWebDiaryEntry(entry('today', '2026-04-14', '2026-04-14T12:00:00.000Z'));
    addWebDiaryEntry(entry('earlier', '2026-04-11', '2026-04-11T08:00:00.000Z'));
    addWebDiaryEntry(entry('outside', '2026-04-07', '2026-04-07T08:00:00.000Z'));

    expect(findWebEntriesByDateRange('2026-04-08', '2026-04-14').map((e) => e.id)).toEqual([
      'earlier',
      'today',
    ]);
    expect(findWebEntriesByDate('2026-04-11').map((e) => e.id)).toEqual(['earlier']);
    expect(findAllWebEntries().map((e) => e.id)).toEqual(['outside', 'earlier', 'today']);
  });

  it('keeps derived web ranges current when entries change', () => {
    addWebDiaryEntry(entry('entry-1', '2026-04-14', '2026-04-14T12:00:00.000Z'));

    updateWebDiaryEntry({
      ...entry('entry-1', '2026-04-14', '2026-04-14T12:00:00.000Z'),
      foodId: 'updated-food',
      mealType: 'dinner',
      quantityG: 250,
    });
    expect(findWebEntriesByDateRange('2026-04-08', '2026-04-14')[0]).toEqual(
      expect.objectContaining({
        foodId: 'updated-food',
        mealType: 'dinner',
        quantityG: 250,
      })
    );

    removeWebDiaryEntry('entry-1');
    expect(findWebEntriesByDateRange('2026-04-08', '2026-04-14')).toEqual([]);
  });

  it('finds the latest serving used for a food', () => {
    addWebDiaryEntry({
      ...entry('first', '2026-04-14', '2026-04-14T08:00:00.000Z'),
      foodId: 'food-1',
      quantityG: 240,
      servingQuantity: 1,
      servingUnit: 'cup',
    });
    addWebDiaryEntry({
      ...entry('latest', '2026-04-14', '2026-04-14T18:00:00.000Z'),
      foodId: 'food-1',
      quantityG: 30,
      servingQuantity: 2,
      servingUnit: 'tbsp',
    });

    expect(findLastWebServingForFood('food-1')).toEqual({
      quantityG: 30,
      servingQuantity: 2,
      servingUnit: 'tbsp',
      mealType: 'lunch',
    });
  });

  it('loads persisted entries after the module is reloaded', () => {
    installMockLocalStorage();
    jest.resetModules();
    const initial = require('../webDiaryEntries') as typeof import('../webDiaryEntries');
    initial.addWebDiaryEntry(entry('persisted', '2026-04-14', '2026-04-14T12:00:00.000Z'));

    jest.resetModules();
    const reloaded = require('../webDiaryEntries') as typeof import('../webDiaryEntries');

    expect(reloaded.findWebEntriesByDate('2026-04-14').map((e) => e.id)).toEqual(['persisted']);
    reloaded.clearWebDiaryEntriesForTests();
  });

  it('removes orphaned quick-add foods when their diary entry is removed', () => {
    addWebFood(food('quick-food'));
    addWebDiaryEntry({
      ...entry('entry-1', '2026-04-14', '2026-04-14T12:00:00.000Z'),
      foodId: 'quick-food',
    });

    removeWebDiaryEntry('entry-1');

    expect(fixtureFoodIds()).toEqual([]);
  });

  it('keeps quick-add foods that are still referenced by another diary entry', () => {
    addWebFood(food('quick-food'));
    addWebDiaryEntry({
      ...entry('entry-1', '2026-04-14', '2026-04-14T12:00:00.000Z'),
      foodId: 'quick-food',
    });
    addWebDiaryEntry({
      ...entry('entry-2', '2026-04-15', '2026-04-15T12:00:00.000Z'),
      foodId: 'quick-food',
    });

    removeWebDiaryEntry('entry-1');

    expect(fixtureFoodIds()).toEqual(['quick-food']);
  });

  it('keeps non-quick-add foods when their diary entry is removed', () => {
    addWebFood(food('library-food', 'user'));
    addWebDiaryEntry({
      ...entry('entry-1', '2026-04-14', '2026-04-14T12:00:00.000Z'),
      foodId: 'library-food',
    });

    removeWebDiaryEntry('entry-1');

    expect(fixtureFoodIds()).toEqual(['library-food']);
  });

  it('replaces stale web seed foods while retaining rows used by diary history', () => {
    addWebFood(food('referenced-seed', 'usda'));
    addWebFood(food('stale-seed', 'afcd'));
    addWebFood(food('user-food', 'user'));
    addWebDiaryEntry({
      ...entry('entry-1', '2026-04-14', '2026-04-14T12:00:00.000Z'),
      foodId: 'referenced-seed',
    });

    replaceWebBundledFoods([food('new-seed', 'usda')]);

    expect(
      findAllWebFoodsIncludingQuickAdd()
        .map((currentFood) => currentFood.id)
        .sort()
    ).toEqual(['new-seed', 'referenced-seed', 'user-food']);
  });
});
