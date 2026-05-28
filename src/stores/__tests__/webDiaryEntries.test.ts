import {
  addWebDiaryEntry,
  clearWebDiaryEntriesForTests,
  findAllWebEntries,
  findWebEntriesByDate,
  findWebEntriesByDateRange,
  removeWebDiaryEntry,
  updateWebDiaryEntry,
} from '../webDiaryEntries';
import type { DiaryEntry } from '@/types';
import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';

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

describe('webDiaryEntries', () => {
  beforeEach(() => {
    clearWebDiaryEntriesForTests();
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
});
