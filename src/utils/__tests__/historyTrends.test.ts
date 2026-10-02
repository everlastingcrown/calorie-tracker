import {
  buildHistoryCsv,
  calculateDailyTotals,
  calculateDailyTotalsFromAggregates,
  calculateStreakDays,
  getDateRange,
  getHistoryDateRange,
  getHistoryDateRangeFromDates,
  getHistoryDayConsumedCalories,
  getHistoryTrendDateRange,
  getMonthlyTrendDates,
  aggregateMonthlyTrend,
  monthOffset,
  getMonthDateRange,
  getExerciseAdjustedTargets,
  getWeekDateRange,
  summarizePeriod,
  summarizeWeeklyNutrition,
  summarizeWeeklyNutritionFromAggregates,
} from '../historyTrends';
import type { BurnEntry, DiaryEntry, Food } from '@/types';

const foods: Food[] = [
  {
    id: 'food-1',
    name: 'Oats',
    caloriesPer100g: 380,
    proteinPer100g: 13,
    carbsPer100g: 67,
    fatPer100g: 7,
    servingSizeG: null,
    barcode: null,
    source: 'user',
    createdAt: '2026-04-01T00:00:00.000Z',
  },
  {
    id: 'food-2',
    name: 'Yogurt',
    caloriesPer100g: 80,
    proteinPer100g: 10,
    carbsPer100g: 4,
    fatPer100g: 2,
    servingSizeG: null,
    barcode: null,
    source: 'user',
    createdAt: '2026-04-01T00:00:00.000Z',
  },
];

function entry(id: string, foodId: string, date: string, quantityG: number): DiaryEntry {
  return {
    id,
    foodId,
    date,
    mealType: 'breakfast',
    quantityG,
    createdAt: `${date}T08:00:00.000Z`,
  };
}

function burnEntry(id: string, date: string, caloriesBurned: number): BurnEntry {
  return {
    id,
    name: 'Walking',
    date,
    durationMinutes: 30,
    caloriesBurned,
    createdAt: `${date}T12:30:00.000Z`,
  };
}

describe('historyTrends', () => {
  it('builds inclusive date ranges ending on the selected date', () => {
    expect(getDateRange('2026-04-08', 3)).toEqual(['2026-04-06', '2026-04-07', '2026-04-08']);
  });

  it('builds all dates for the anchor month', () => {
    const dates = getMonthDateRange('2026-02-14');

    expect(dates[0]).toBe('2026-02-01');
    expect(dates[dates.length - 1]).toBe('2026-02-28');
    expect(dates).toHaveLength(28);
  });

  it('builds Sunday-start week ranges for the anchor date', () => {
    expect(getWeekDateRange('2026-04-08')).toEqual([
      '2026-04-05',
      '2026-04-06',
      '2026-04-07',
      '2026-04-08',
      '2026-04-09',
      '2026-04-10',
      '2026-04-11',
    ]);
  });

  it('uses the selected calendar month for the monthly summary range', () => {
    const week = getWeekDateRange('2026-04-08');
    expect(getHistoryTrendDateRange('week', '2026-04-08', week)).toEqual(week);
    expect(getHistoryTrendDateRange('month', '2026-02-08', week)).toEqual(
      getMonthDateRange('2026-02-08')
    );
    expect(monthOffset('2026-01-31', 1)).toBe('2026-02-01');
    const trendDates = getMonthlyTrendDates('2026-02-08', 2);
    expect(trendDates[0]).toBe('2026-01-01');
    expect(trendDates[trendDates.length - 1]).toBe('2026-02-28');
  });

  it('aggregates one average intake and adjusted target per calendar month', () => {
    expect(
      aggregateMonthlyTrend(
        [
          { date: '2026-01-31', calories: 500, hasFoodEntries: true },
          { date: '2026-02-01', calories: 300, hasFoodEntries: true },
          { date: '2026-02-02', calories: 0, hasFoodEntries: false },
          { date: '2026-02-03', calories: 700, hasFoodEntries: true },
        ],
        [
          { date: '2026-01-31', calories: 1000 },
          { date: '2026-02-01', calories: 1200 },
          { date: '2026-02-02', calories: 1600 },
          { date: '2026-02-03', calories: 1400 },
        ]
      )
    ).toEqual({
      totals: [
        { date: '2026-01-01', calories: 500, hasFoodEntries: true },
        { date: '2026-02-01', calories: 500, hasFoodEntries: true },
      ],
      targets: [
        { date: '2026-01-01', calories: 1000 },
        { date: '2026-02-01', calories: 1400 },
      ],
    });
  });

  it('builds the full history date range from earliest entry through today', () => {
    expect(
      getHistoryDateRange(
        [
          entry('entry-1', 'food-1', '2026-04-07', 50),
          entry('entry-2', 'food-2', '2026-04-05', 200),
        ],
        '2026-04-08'
      )
    ).toEqual(['2026-04-05', '2026-04-06', '2026-04-07', '2026-04-08']);
  });

  it('includes future-dated entries in the full history date range', () => {
    expect(
      getHistoryDateRange([entry('entry-1', 'food-1', '2026-04-10', 50)], '2026-04-08')
    ).toEqual(['2026-04-10']);
  });

  it('builds the full history date range from diary and burn entries', () => {
    expect(
      getHistoryDateRange([entry('entry-1', 'food-1', '2026-04-07', 50)], '2026-04-08', [
        burnEntry('burn-1', '2026-04-05', 120),
      ])
    ).toEqual(['2026-04-05', '2026-04-06', '2026-04-07', '2026-04-08']);
  });

  it('exports today when there are no history entries', () => {
    expect(getHistoryDateRange([], '2026-04-08')).toEqual(['2026-04-08']);
  });

  it('builds full history date ranges from aggregate dates', () => {
    expect(getHistoryDateRangeFromDates(['2026-04-07', '2026-04-05'], '2026-04-08')).toEqual([
      '2026-04-05',
      '2026-04-06',
      '2026-04-07',
      '2026-04-08',
    ]);
  });

  it('calculates daily totals from diary entries and foods', () => {
    const totals = calculateDailyTotals(
      [
        entry('entry-1', 'food-1', '2026-04-07', 50),
        entry('entry-2', 'food-2', '2026-04-07', 200),
        entry('entry-3', 'missing-food', '2026-04-08', 100),
        entry('entry-4', 'food-1', '2026-04-09', 100),
      ],
      foods,
      [],
      ['2026-04-07', '2026-04-08']
    );

    expect(totals).toEqual([
      {
        date: '2026-04-07',
        calories: 350,
        consumedCalories: 350,
        burnedCalories: 0,
        exerciseAdjustments: { manual: 0, positiveHealth: 0, negativeHealth: 0 },
        hasFoodEntries: true,
      },
      {
        date: '2026-04-08',
        calories: 0,
        consumedCalories: 0,
        burnedCalories: 0,
        exerciseAdjustments: { manual: 0, positiveHealth: 0, negativeHealth: 0 },
        hasFoodEntries: true,
      },
    ]);
  });

  it('subtracts exercise burn from daily net calories', () => {
    const totals = calculateDailyTotals(
      [entry('entry-1', 'food-1', '2026-04-07', 100)],
      foods,
      [burnEntry('burn-1', '2026-04-07', 125), burnEntry('burn-2', '2026-04-08', 200)],
      ['2026-04-07', '2026-04-08']
    );

    expect(totals).toEqual([
      {
        date: '2026-04-07',
        consumedCalories: 380,
        burnedCalories: 125,
        exerciseAdjustments: { manual: 125, positiveHealth: 0, negativeHealth: 0 },
        calories: 255,
        hasFoodEntries: true,
      },
      {
        date: '2026-04-08',
        consumedCalories: 0,
        burnedCalories: 200,
        exerciseAdjustments: { manual: 200, positiveHealth: 0, negativeHealth: 0 },
        calories: -200,
        hasFoodEntries: false,
      },
    ]);
  });

  it('treats a negative synced offset as calorie burn in net totals', () => {
    const syncedOffset = {
      ...burnEntry('health-connect', '2026-04-07', -125),
      sourceType: 'synced_active_calories' as const,
      sourceName: 'Health Connect',
    };

    const [total] = calculateDailyTotals(
      [entry('entry-1', 'food-1', '2026-04-07', 100)],
      foods,
      [syncedOffset],
      ['2026-04-07']
    );

    expect(total).toMatchObject({ consumedCalories: 380, burnedCalories: 125, calories: 255 });
  });

  it('uses Diary intake totals for month cells across empty, partial, full, and burn days', () => {
    const totals = calculateDailyTotals(
      [
        entry('partial', 'food-1', '2026-04-06', 50),
        entry('full-1', 'food-1', '2026-04-07', 100),
        entry('full-2', 'food-2', '2026-04-07', 200),
        entry('burn-day', 'food-1', '2026-04-08', 100),
      ],
      foods,
      [burnEntry('health-burn', '2026-04-08', 125)],
      ['2026-04-05', '2026-04-06', '2026-04-07', '2026-04-08']
    );

    expect(totals.map(getHistoryDayConsumedCalories)).toEqual([0, 190, 540, 380]);
    expect(totals[3]).toMatchObject({ calories: 255, consumedCalories: 380, burnedCalories: 125 });
  });

  it('does not double-count a synced activity included in its daily total', () => {
    const dailyTotal: BurnEntry = {
      ...burnEntry('health-garmin-2026-04-07', '2026-04-07', 500),
      sourceType: 'synced_total_calories',
      sourceName: 'Garmin',
    };
    const activity: BurnEntry = {
      ...burnEntry('garmin-activity-run-1', '2026-04-07', 125),
      sourceType: 'synced_active_calories',
      sourceName: 'Garmin',
    };

    const [total] = calculateDailyTotals([], foods, [dailyTotal, activity], ['2026-04-07']);

    expect(total.burnedCalories).toBe(500);
  });

  it('retrieves a finalized prior-day total using the full maintenance baseline', () => {
    const syncedTotal: BurnEntry = {
      ...burnEntry('health-garmin-2026-04-07', '2026-04-07', 2600),
      sourceType: 'synced_total_calories',
      sourceName: 'Garmin',
      syncedAt: '2026-04-07T12:00:00.000Z',
    };

    const [total] = calculateDailyTotals(
      [],
      foods,
      [syncedTotal],
      ['2026-04-07'],
      () => 2400,
      new Date('2026-04-08T00:01:00')
    );

    expect(total).toMatchObject({ burnedCalories: 200, calories: -200 });
  });

  it('calculates daily totals from aggregate rows', () => {
    expect(
      calculateDailyTotalsFromAggregates(
        [{ date: '2026-04-07', calories: 450, protein: 20, carbs: 40, fat: 10 }],
        [{ date: '2026-04-07', caloriesBurned: 125 }],
        ['2026-04-07', '2026-04-08']
      )
    ).toEqual([
      {
        date: '2026-04-07',
        consumedCalories: 450,
        burnedCalories: 125,
        calories: 325,
        hasFoodEntries: true,
      },
      {
        date: '2026-04-08',
        consumedCalories: 0,
        burnedCalories: 0,
        calories: 0,
        hasFoodEntries: false,
      },
    ]);
  });

  it('uses each historical target across a mid-period change, including empty days', () => {
    expect(
      getExerciseAdjustedTargets(
        [
          {
            date: '2026-04-07',
            calories: 1800,
            burnedCalories: 250,
            hasFoodEntries: true,
          },
          { date: '2026-04-08', calories: 0, burnedCalories: 0, hasFoodEntries: false },
          { date: '2026-04-09', calories: 1900, burnedCalories: 100, hasFoodEntries: true },
        ],
        (date) => (date < '2026-04-09' ? 2000 : 2100)
      )
    ).toEqual([
      { date: '2026-04-07', calories: 2250 },
      { date: '2026-04-08', calories: 2000 },
      { date: '2026-04-09', calories: 2200 },
    ]);
  });

  it('uses signed historical offsets and respects the adjustment settings', () => {
    const days = [{ date: '2026-04-07', calories: 0, burnedCalories: -200, hasFoodEntries: true }];
    expect(getExerciseAdjustedTargets(days, () => 2100)).toEqual([
      { date: '2026-04-07', calories: 1900 },
    ]);
    expect(getExerciseAdjustedTargets(days, () => 2100, false)).toEqual([
      { date: '2026-04-07', calories: 2100 },
    ]);
  });

  it('keeps a finalized synced total exact even below the normal target floor', () => {
    const days = [
      { date: '2026-04-07', calories: 0, burnedCalories: -1300, hasSyncedTotalCalories: true },
    ];
    expect(getExerciseAdjustedTargets(days, () => 2100)).toEqual([
      { date: '2026-04-07', calories: 800 },
    ]);
  });

  it('tracks consecutive latest days at or below target', () => {
    expect(
      calculateStreakDays(
        [
          { date: '2026-04-05', calories: 2500 },
          { date: '2026-04-06', calories: 1700 },
          { date: '2026-04-07', calories: 1850 },
          { date: '2026-04-08', calories: 0 },
        ],
        2000
      )
    ).toBe(0);

    expect(
      calculateStreakDays(
        [
          { date: '2026-04-05', calories: 2500 },
          { date: '2026-04-06', calories: 1700 },
          { date: '2026-04-07', calories: 1850 },
        ],
        2000
      )
    ).toBe(2);
  });

  it('summarizes a period with no empty days', () => {
    const summary = summarizePeriod(
      [
        { date: '2026-04-07', calories: 1500, hasFoodEntries: true },
        { date: '2026-04-08', calories: 2100, hasFoodEntries: true },
      ],
      2200
    );

    expect(summary).toEqual({
      averageCalories: 1800,
      loggedDays: 2,
      streakDays: 2,
      totalCalories: 3600,
    });
  });

  it('excludes an empty day from the period average and total', () => {
    const summary = summarizePeriod(
      [
        { date: '2026-04-06', calories: -500, hasFoodEntries: false },
        { date: '2026-04-07', calories: 1500, hasFoodEntries: true },
        { date: '2026-04-08', calories: 2100, hasFoodEntries: true },
      ],
      2200
    );

    expect(summary).toMatchObject({ averageCalories: 1800, loggedDays: 2, totalCalories: 3600 });
  });

  it('returns zero summary calories when every day is empty', () => {
    const summary = summarizePeriod(
      [
        { date: '2026-04-06', calories: 0, hasFoodEntries: false },
        { date: '2026-04-07', calories: -500, hasFoodEntries: false },
      ],
      2200
    );

    expect(summary).toMatchObject({ averageCalories: 0, loggedDays: 0, totalCalories: 0 });
  });

  it('summarizes logged days across a target change without counting empty days', () => {
    const totals = calculateDailyTotalsFromAggregates(
      [
        { date: '2026-04-07', calories: 1800, protein: 0, carbs: 0, fat: 0 },
        { date: '2026-04-09', calories: 2200, protein: 0, carbs: 0, fat: 0 },
      ],
      [{ date: '2026-04-08', caloriesBurned: 400 }],
      ['2026-04-07', '2026-04-08', '2026-04-09']
    );
    const targets = getExerciseAdjustedTargets(totals, (date) =>
      date < '2026-04-09' ? 2000 : 2100
    );

    expect(targets.map((target) => target.calories)).toEqual([2000, 2400, 2100]);
    expect(summarizePeriod(totals, 2100)).toMatchObject({
      averageCalories: 2000,
      loggedDays: 2,
      totalCalories: 4000,
    });
  });

  it('clamps a negative logged-day average to zero', () => {
    expect(
      summarizePeriod([{ date: '2026-04-07', calories: -100, hasFoodEntries: true }], null)
    ).toMatchObject({ averageCalories: 0, loggedDays: 1, totalCalories: -100 });
  });

  it('exports daily totals as spreadsheet-compatible CSV', () => {
    expect(
      buildHistoryCsv([
        { date: '2026-04-07', consumedCalories: 450, burnedCalories: 100, calories: 350 },
        { date: '2026-04-08', consumedCalories: 0, burnedCalories: 210, calories: -210 },
      ])
    ).toBe(
      'Date,Consumed Calories,Exercise Calories Burned,Net Calories\r\n' +
        '2026-04-07,450,100,350\r\n' +
        '2026-04-08,0,210,-210\r\n'
    );
  });

  it('uses locale-aware decimal and field separators', () => {
    expect(
      buildHistoryCsv(
        [
          {
            date: '2026-04-07',
            consumedCalories: 1234.5,
            burnedCalories: 10.25,
            calories: 1224.25,
          },
        ],
        'de-DE'
      )
    ).toBe(
      'Date;Consumed Calories;Exercise Calories Burned;Net Calories\r\n' +
        '2026-04-07;1234,5;10,25;1224,25\r\n'
    );
  });

  it('exports an empty selection safely and protects spreadsheet formulas', () => {
    expect(buildHistoryCsv([], 'en-US')).toBe(
      'Date,Consumed Calories,Exercise Calories Burned,Net Calories\r\n'
    );
    expect(
      buildHistoryCsv(
        [{ date: '=2+2', consumedCalories: 1, burnedCalories: 0, calories: 1 }],
        'en-US'
      )
    ).toContain("'=2+2,1,0,1");
  });

  it('summarizes weekly nutrition from diary entries and foods only', () => {
    const summary = summarizeWeeklyNutrition(
      [
        entry('entry-1', 'food-1', '2026-04-06', 100),
        entry('entry-2', 'food-2', '2026-04-07', 200),
        entry('entry-3', 'food-1', '2026-04-13', 100),
      ],
      foods,
      getWeekDateRange('2026-04-08'),
      300
    );

    expect(summary.averageCalories).toBe(270);
    expect(summary.totalCalories).toBe(540);
    expect(summary.calorieTargetDifference).toBe(-30);
    expect(summary.macroAverages).toEqual({ protein: 16.5, carbs: 37.5, fat: 5.5 });
    expect(summary.macroPercentages).toEqual({ protein: 25, carbs: 56, fat: 19 });
  });

  it('summarizes weekly nutrition from aggregate rows', () => {
    const summary = summarizeWeeklyNutritionFromAggregates(
      [
        { date: '2026-04-06', calories: 380, protein: 13, carbs: 67, fat: 7 },
        { date: '2026-04-07', calories: 160, protein: 20, carbs: 8, fat: 4 },
      ],
      getWeekDateRange('2026-04-08'),
      300
    );

    expect(summary.averageCalories).toBe(270);
    expect(summary.totalCalories).toBe(540);
    expect(summary.calorieTargetDifference).toBe(-30);
    expect(summary.macroAverages).toEqual({ protein: 16.5, carbs: 37.5, fat: 5.5 });
  });
});

describe('source-scoped exercise target settings', () => {
  it.each([false, true])('preserves manual calories with reduction=%s', (reduce) => {
    const date = '2026-04-07';
    const burns: BurnEntry[] = [
      burnEntry('manual', date, 300),
      { ...burnEntry('legacy', date, 100), sourceType: undefined },
      { ...burnEntry('active', date, 200), sourceType: 'synced_active_calories' },
      { ...burnEntry('total', date, 1900), sourceType: 'synced_total_calories' },
    ];
    const days = calculateDailyTotals(
      [],
      foods,
      burns,
      [date],
      () => 2100,
      new Date('2026-04-08T12:00:00')
    );
    expect(getExerciseAdjustedTargets(days, () => 2100, reduce, false)).toEqual([
      { date, calories: reduce ? 2300 : 2500 },
    ]);
    expect(getExerciseAdjustedTargets(days, () => 2100, reduce, true)).toEqual([
      { date, calories: reduce ? 2500 : 2700 },
    ]);
    const aggregates = calculateDailyTotalsFromAggregates(
      [],
      [
        {
          date,
          caloriesBurned: days[0].burnedCalories!,
          exerciseAdjustments: days[0].exerciseAdjustments,
          hasSyncedTotalCalories: true,
        },
      ],
      [date]
    );
    expect(getExerciseAdjustedTargets(aggregates, () => 2100, reduce, false)).toEqual(
      getExerciseAdjustedTargets(days, () => 2100, reduce, false)
    );
  });
});
