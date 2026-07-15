import {
  getBurnDisplayDetails,
  getDisplayBurnCalories,
  interpolateTdeeToSyncTime,
} from '../tdeeOffset';
import type { BurnEntry } from '@/types';

function syncedTotalBurn(overrides: Partial<BurnEntry> = {}): BurnEntry {
  return {
    id: 'health-google-fit-2026-04-14',
    name: 'Google Fit TDEE offset',
    date: '2026-04-14',
    durationMinutes: 0,
    caloriesBurned: 1300,
    createdAt: '2026-04-14T12:00:00.000Z',
    sourceType: 'synced_total_calories',
    syncedAt: '2026-04-14T12:00:00.000Z',
    sourceName: 'Google Fit',
    ...overrides,
  };
}

describe('tdeeOffset', () => {
  it('linearly interpolates TDEE to the sync time', () => {
    expect(interpolateTdeeToSyncTime(2400, '2026-04-14', '2026-04-14T12:00:00.000Z')).toEqual({
      calories: 1200,
      ratio: 0.5,
    });
  });

  it('uses synced total calories above the maintenance baseline as the displayed offset', () => {
    const details = getBurnDisplayDetails(syncedTotalBurn({ caloriesBurned: 2600 }), 2400);

    expect(details).toMatchObject({
      displayCalories: 200,
      rawCalories: 2600,
      interpolatedTdee: null,
      syncRatio: null,
      isSyncedTotal: true,
    });
    expect(details.explanation).toBe(
      '2600 kcal synced total - 2400 kcal maintenance baseline = 200 kcal offset.'
    );
    expect(details.breakdown).toEqual([
      { label: 'Source', value: 'Google Fit' },
      { label: 'Synced total burn', value: '2600 kcal' },
      { label: 'Maintenance baseline', value: '2400 kcal' },
      { label: 'Calculation date', value: '2026-04-14' },
      { label: 'Source sync time', value: '2026-04-14T12:00:00.000Z' },
      { label: 'Calories above baseline', value: '200 kcal' },
      { label: 'Displayed offset', value: '200 kcal' },
    ]);
  });

  it('does not credit synced total calories before they exceed the daily target', () => {
    const details = getBurnDisplayDetails(syncedTotalBurn(), 2400);

    expect(details).toMatchObject({
      displayCalories: 0,
      rawCalories: 1300,
      interpolatedTdee: null,
      syncRatio: null,
      isSyncedTotal: true,
    });
    expect(details.explanation).toBe(
      '1300 kcal synced total - 2400 kcal maintenance baseline = 0 kcal offset.'
    );
  });

  it('formats synced total explanations in the selected energy unit', () => {
    const details = getBurnDisplayDetails(
      syncedTotalBurn({ caloriesBurned: 2600 }),
      2400,
      'metric'
    );

    expect(details.explanation).toBe(
      '10878 kJ synced total - 10042 kJ maintenance baseline = 837 kJ offset.'
    );
  });

  it('includes synced Health Connect record details in the breakdown', () => {
    const details = getBurnDisplayDetails(
      syncedTotalBurn({
        sourceName: 'Garmin Health Connect',
        syncDetails: [
          {
            recordType: 'TotalCaloriesBurned',
            startTime: '2026-04-14T00:00:00.000Z',
            endTime: '2026-04-14T17:22:00.000Z',
            calories: 1433,
            source: 'com.garmin.android.apps.connectmobile',
            modifiedAt: '2026-04-14T17:23:00.000Z',
            usedInImport: true,
          },
          {
            recordType: 'TotalCaloriesBurned',
            startTime: '2026-04-14T17:22:00.000Z',
            endTime: '2026-04-14T17:58:00.000Z',
            calories: 425,
            source: 'com.garmin.android.apps.connectmobile',
            modifiedAt: '2026-04-14T17:59:00.000Z',
            usedInImport: true,
          },
        ],
      }),
      2400
    );

    expect(details.breakdown).toEqual(
      expect.arrayContaining([
        { label: 'Synced record 1 type', value: 'TotalCaloriesBurned' },
        { label: 'Synced record 1 start time', value: '2026-04-14T00:00:00.000Z' },
        { label: 'Synced record 1 end time', value: '2026-04-14T17:22:00.000Z' },
        { label: 'Synced record 1 calories', value: '1433 kcal' },
        { label: 'Synced record 1 source', value: 'com.garmin.android.apps.connectmobile' },
        { label: 'Synced record 1 modified time', value: '2026-04-14T17:23:00.000Z' },
        { label: 'Synced record 1 used', value: 'Yes' },
        { label: 'Synced record 2 start time', value: '2026-04-14T17:22:00.000Z' },
        { label: 'Synced record 2 calories', value: '425 kcal' },
      ])
    );
  });

  it('leaves manual exercise burn unchanged', () => {
    const entry = syncedTotalBurn({
      id: 'manual-1',
      name: 'Walking',
      durationMinutes: 30,
      caloriesBurned: 210,
      sourceType: 'manual',
    });

    expect(getDisplayBurnCalories(entry, 2400)).toBe(210);
  });

  it('explains when no TDEE estimate is available', () => {
    const details = getBurnDisplayDetails(syncedTotalBurn(), null);

    expect(details.displayCalories).toBe(1300);
    expect(details.interpolatedTdee).toBeNull();
    expect(details.explanation).toBe(
      'Set a calorie target to compare synced total burn against estimated maintenance.'
    );
  });
});
