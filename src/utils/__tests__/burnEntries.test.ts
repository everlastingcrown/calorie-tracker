import { isSyncedBurnChild, orderBurnEntriesWithSyncedChildren } from '../burnEntries';
import type { BurnEntry } from '@/types';

function burn(overrides: Partial<BurnEntry>): BurnEntry {
  return {
    id: 'burn',
    name: 'Burn',
    date: '2026-06-02',
    durationMinutes: 30,
    caloriesBurned: 100,
    createdAt: '2026-06-02T12:00:00.000Z',
    ...overrides,
  };
}

it('orders synced activities immediately after their matching daily total', () => {
  const parent = burn({
    id: 'health-garmin-2026-06-02',
    sourceType: 'synced_total_calories',
    sourceName: 'Garmin',
  });
  const child = burn({
    id: 'garmin-activity-run-1',
    sourceType: 'synced_active_calories',
    sourceName: 'Garmin',
    createdAt: '2026-06-02T15:00:00.000Z',
  });
  const manual = burn({ id: 'manual', createdAt: '2026-06-02T14:00:00.000Z' });

  expect(isSyncedBurnChild(child, [child, manual, parent])).toBe(true);
  expect(
    orderBurnEntriesWithSyncedChildren([child, manual, parent]).map((entry) => entry.id)
  ).toEqual(['manual', 'health-garmin-2026-06-02', 'garmin-activity-run-1']);
});
