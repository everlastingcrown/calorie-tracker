import {
  getBurnDisplayDetails,
  getDisplayBurnCalories,
  getBurnTargetAdjustment,
  getBurnTargetExclusionNote,
  getGoalExcludedTargetCalories,
  interpolateTdeeToSyncTime,
} from '../tdeeOffset';
import type { BurnEntry } from '@/types';
import { getExerciseAdjustedCalorieTargetProgress } from '../calorieTargets';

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

  it('interpolates from zero at the start of the day to the full daily baseline', () => {
    expect(interpolateTdeeToSyncTime(2400, '2026-04-14', '2026-04-14T00:00:00.000Z')).toEqual({
      calories: 0,
      ratio: 0,
    });
    expect(interpolateTdeeToSyncTime(2400, '2026-04-14', '2026-04-15T00:00:00.000Z')).toEqual({
      calories: 2400,
      ratio: 1,
    });
  });

  it('falls back to the full baseline when the sync time cannot be parsed', () => {
    expect(interpolateTdeeToSyncTime(2400, '2026-04-14', 'invalid')).toEqual({
      calories: 2400,
      ratio: 1,
    });
  });

  it('matches the widget exercise adjustment for a representative in-progress day', () => {
    const details = getBurnDisplayDetails(
      syncedTotalBurn({ caloriesBurned: 1400 }),
      2400,
      'imperial',
      new Date('2026-04-14T23:00:00')
    );

    expect(details).toMatchObject({
      displayCalories: 200,
      rawCalories: 1400,
      interpolatedTdee: 1200,
      syncRatio: 0.5,
      isSyncedTotal: true,
    });
    expect(details.explanation).toBe(
      '1400 kcal synced total - 1200 kcal interpolated goal-excluded target = 200 kcal offset.'
    );
    expect(details.breakdown).toEqual([
      { label: 'Source', value: 'Google Fit' },
      { label: 'Type', value: 'Total calories' },
      { label: 'Duration', value: 'Not provided' },
      { label: 'Synced total burn', value: '1400 kcal' },
      { label: 'Goal-excluded target to sync time', value: '1200 kcal' },
      { label: 'Calculation date', value: '2026-04-14' },
      { label: 'Source sync time', value: '2026-04-14T12:00:00.000Z' },
      { label: 'Calories relative to goal-excluded target', value: '200 kcal' },
      { label: 'Displayed offset', value: '200 kcal' },
    ]);
  });

  it('credits synced total calories once they exceed the baseline at the sync time', () => {
    const details = getBurnDisplayDetails(
      syncedTotalBurn(),
      2400,
      'imperial',
      new Date('2026-04-14T23:00:00')
    );

    expect(details).toMatchObject({
      displayCalories: 100,
      rawCalories: 1300,
      interpolatedTdee: 1200,
      syncRatio: 0.5,
      isSyncedTotal: true,
    });
    expect(details.explanation).toBe(
      '1300 kcal synced total - 1200 kcal interpolated goal-excluded target = 100 kcal offset.'
    );
  });

  it('forces a prior-day baseline to 100% without another sync', () => {
    const details = getBurnDisplayDetails(
      syncedTotalBurn({ caloriesBurned: 2600 }),
      2400,
      'imperial',
      new Date('2026-04-15T00:01:00')
    );

    expect(details).toMatchObject({
      displayCalories: 200,
      interpolatedTdee: 2400,
      syncRatio: 1,
      syncedAt: '2026-04-14T12:00:00.000Z',
    });
    expect(details.breakdown).toContainEqual({
      label: 'End-of-day goal-excluded target',
      value: '2400 kcal',
    });
    expect(details.breakdown.map(({ label }) => label)).not.toContain(
      'Goal-excluded target to sync time'
    );
  });

  it('keeps the sync-time baseline during the entry day', () => {
    expect(
      getDisplayBurnCalories(
        syncedTotalBurn({ caloriesBurned: 1400 }),
        2400,
        new Date('2026-04-14T23:00:00')
      )
    ).toBe(200);
  });

  it('formats synced total explanations in the selected energy unit', () => {
    const details = getBurnDisplayDetails(
      syncedTotalBurn({ caloriesBurned: 2600 }),
      2400,
      'metric',
      new Date('2026-04-14T23:00:00')
    );

    expect(details.explanation).toBe(
      '10878 kJ synced total - 5021 kJ interpolated goal-excluded target = 5858 kJ offset.'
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

  it('snapshots positive and negative total-calorie target regimes', () => {
    const calculationTime = new Date('2026-04-14T23:00:00');
    const regimes = [
      {
        name: 'positive burn with increase on',
        caloriesBurned: -1400,
        reduce: true,
        increase: true,
      },
      {
        name: 'positive burn with increase off',
        caloriesBurned: -1400,
        reduce: true,
        increase: false,
      },
      {
        name: 'negative burn with reduction on',
        caloriesBurned: -1000,
        reduce: true,
        increase: true,
      },
      {
        name: 'negative burn with reduction off',
        caloriesBurned: -1000,
        reduce: false,
        increase: true,
      },
    ].map(({ name, caloriesBurned, reduce, increase }) => {
      const burn = syncedTotalBurn({ caloriesBurned });
      const displayCalories = getDisplayBurnCalories(burn, 2400, calculationTime);
      const targetAdjustment = getBurnTargetAdjustment(
        burn,
        2400,
        reduce,
        increase,
        calculationTime
      );
      const target = getExerciseAdjustedCalorieTargetProgress(
        500,
        2000,
        targetAdjustment,
        reduce,
        increase
      );
      return { name, displayCalories, targetAdjustment, adjustedBudget: target.adjustedBudget };
    });

    expect(regimes).toMatchInlineSnapshot(`
      [
        {
          "adjustedBudget": 2200,
          "displayCalories": 200,
          "name": "positive burn with increase on",
          "targetAdjustment": 200,
        },
        {
          "adjustedBudget": 2000,
          "displayCalories": 200,
          "name": "positive burn with increase off",
          "targetAdjustment": 0,
        },
        {
          "adjustedBudget": 1800,
          "displayCalories": -200,
          "name": "negative burn with reduction on",
          "targetAdjustment": -200,
        },
        {
          "adjustedBudget": 2000,
          "displayCalories": -200,
          "name": "negative burn with reduction off",
          "targetAdjustment": 0,
        },
      ]
    `);
  });

  it('uses the saved goal effect instead of the maintenance estimate', () => {
    const target = {
      id: 'macro',
      calories: 2100,
      maintenanceCalories: 2600,
      goalAdjustmentCalories: -300,
      proteinG: null,
      carbsG: null,
      fatG: null,
      effectiveFrom: '2026-04-14',
    };
    const baseline = getGoalExcludedTargetCalories(target);
    expect(baseline).toBe(2400);
    expect(
      getBurnTargetAdjustment(
        syncedTotalBurn({ caloriesBurned: 2700 }),
        baseline,
        true,
        true,
        new Date('2026-04-15T00:01:00')
      )
    ).toBe(300);
    expect(getExerciseAdjustedCalorieTargetProgress(0, target.calories, 300).adjustedBudget).toBe(
      2400
    );
    expect(getGoalExcludedTargetCalories({ ...target, goalAdjustmentCalories: 0 })).toBe(2100);
    expect(
      getBurnTargetAdjustment(
        syncedTotalBurn({ caloriesBurned: 2700 }),
        2100,
        true,
        true,
        new Date('2026-04-15T00:01:00')
      )
    ).toBe(600);
  });

  it('gates synced active calories with the positive adjustment setting', () => {
    const active = syncedTotalBurn({ sourceType: 'synced_active_calories', caloriesBurned: -200 });
    expect(getBurnTargetAdjustment(active, 2100, true, false)).toBe(0);
    expect(getBurnTargetAdjustment(active, 2100, true, true)).toBe(200);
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
      'Set a calorie target to compare synced total burn against your target.'
    );
  });
});

describe('manual exercise target adjustments', () => {
  it.each([
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ])(
    'counts explicit and legacy manual entries with reduce=%s and increase=%s',
    (reduce, increase) => {
      for (const sourceType of ['manual', undefined] as const) {
        const entry = syncedTotalBurn({ sourceType, caloriesBurned: 210 });
        expect(getBurnTargetAdjustment(entry, 2400, reduce, increase)).toBe(210);
      }
    }
  );
});

describe('burn target exclusion notes', () => {
  it.each(['Apple Health', 'Google Fit'])(
    'tracks positive and negative settings for %s',
    (sourceName) => {
      const positive = syncedTotalBurn({ sourceName, caloriesBurned: 2600 });
      const negative = syncedTotalBurn({ sourceName, caloriesBurned: 2200 });
      const active = syncedTotalBurn({
        sourceName,
        sourceType: 'synced_active_calories',
        caloriesBurned: 300,
      });
      for (const entry of [positive, active]) {
        expect(getBurnTargetExclusionNote(entry, [entry], 2400, true, false)).toBe(
          'Does not count toward target'
        );
        expect(getBurnTargetExclusionNote(entry, [entry], 2400, false, true)).toBeNull();
      }
      expect(getBurnTargetExclusionNote(negative, [negative], 2400, false, true)).toBe(
        'Does not count toward target'
      );
      expect(getBurnTargetExclusionNote(negative, [negative], 2400, true, false)).toBeNull();
      const entries = [positive, active];
      expect(getBurnTargetExclusionNote(active, entries, 2400, true, true)).toBe(
        'Included in daily total'
      );
      expect(getBurnTargetExclusionNote(active, entries, 2400, true, false)).toBe(
        'Does not count toward target'
      );
      const manual = syncedTotalBurn({ sourceType: 'manual', caloriesBurned: 300 });
      expect(getBurnTargetExclusionNote(manual, [manual], 2400, false, false)).toBeNull();
    }
  );
});
