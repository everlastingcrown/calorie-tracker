import { addWebDiaryEntry, clearWebDiaryEntriesForTests } from '@/stores/webDiaryEntries';
import { findWebFoodReferences } from '../foodReferences';
import { installMockLocalStorage } from '@/stores/testUtils/webStorageTestUtils';
import { writeWebStorageArray } from '@/stores/webStorage';
jest.mock('@/db/database', () => ({ getDatabase: jest.fn() }));

it('returns all diary blockers and deduplicates saved meals across bounded windows', () => {
  installMockLocalStorage();
  globalThis.localStorage.clear();
  clearWebDiaryEntriesForTests();
  for (let index = 0; index < 6; index++) {
    addWebDiaryEntry({
      id: `entry-${index}`,
      foodId: 'food',
      date: `2026-10-0${index + 1}`,
      mealType: 'lunch',
      quantityG: 100,
      createdAt: '2026-10-01T00:00:00Z',
    });
  }
  writeWebStorageArray('meal-combo-items', [
    { foodId: 'food', comboId: 'meal' },
    { foodId: 'food', comboId: 'meal' },
    { foodId: 'other', comboId: 'other' },
  ]);
  writeWebStorageArray('meal-combos', [
    { id: 'meal', name: 'Lunch' },
    { id: 'other', name: 'Other' },
  ]);
  const first = findWebFoodReferences('food');
  expect(first.total).toBe(7);
  expect(first.items).toHaveLength(5);
  expect(first.items[0]).toMatchObject({ id: 'entry-5', date: '2026-10-06' });
  const expanded = findWebFoodReferences('food', 25);
  expect(expanded.items).toHaveLength(7);
  expect(expanded.items[6]).toEqual({ kind: 'meal', id: 'meal', label: 'Lunch', date: null });
  expect(findWebFoodReferences('missing')).toEqual({ total: 0, items: [] });
});
