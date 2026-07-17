import {
  buildHistoryCsv,
  calculateDailyTotals,
  calculateDailyTotalsFromAggregates,
  calculateStreakDays,
  getDateRange,
  getHistoryDateRange,
  getHistoryDateRangeFromDates,
  getMonthDateRange,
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
      { date: '2026-04-07', calories: 350, consumedCalories: 350, burnedCalories: 0 },
      { date: '2026-04-08', calories: 0, consumedCalories: 0, burnedCalories: 0 },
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
      { date: '2026-04-07', consumedCalories: 380, burnedCalories: 125, calories: 255 },
      { date: '2026-04-08', consumedCalories: 0, burnedCalories: 200, calories: -200 },
    ]);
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

  it('calculates daily totals from aggregate rows', () => {
    expect(
      calculateDailyTotalsFromAggregates(
        [{ date: '2026-04-07', calories: 450, protein: 20, carbs: 40, fat: 10 }],
        [{ date: '2026-04-07', caloriesBurned: 125 }],
        ['2026-04-07', '2026-04-08']
      )
    ).toEqual([
      { date: '2026-04-07', consumedCalories: 450, burnedCalories: 125, calories: 325 },
      { date: '2026-04-08', consumedCalories: 0, burnedCalories: 0, calories: 0 },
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

  it('summarizes averages, logged days, totals, and streak', () => {
    const summary = summarizePeriod(
      [
        { date: '2026-04-06', calories: 0 },
        { date: '2026-04-07', calories: 1500 },
        { date: '2026-04-08', calories: 2100 },
      ],
      2200
    );

    expect(summary).toEqual({
      averageCalories: 1200,
      loggedDays: 2,
      streakDays: 2,
      totalCalories: 3600,
    });
  });

  it('exports daily totals as CSV', () => {
    expect(
      buildHistoryCsv([
        { date: '2026-04-07', consumedCalories: 450, burnedCalories: 100, calories: 350 },
        { date: '2026-04-08', consumedCalories: 0, burnedCalories: 210, calories: -210 },
      ])
    ).toBe(
      'Date,Consumed Calories,Exercise Calories Burned,Net Calories\n2026-04-07,450,100,350\n2026-04-08,0,210,-210\n'
    );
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

    expect(summary.averageCalories).toBe(77);
    expect(summary.totalCalories).toBe(540);
    expect(summary.calorieTargetDifference).toBe(-223);
    expect(summary.macroAverages).toEqual({ protein: 4.7, carbs: 10.7, fat: 1.6 });
    expect(summary.macroPercentages).toEqual({ protein: 25, carbs: 56, fat: 19 });
    expect(summary.bestDay).toMatchObject({ date: '2026-04-07', calories: 160 });
    expect(summary.worstDay).toMatchObject({ date: '2026-04-06', calories: 380 });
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

    expect(summary.averageCalories).toBe(77);
    expect(summary.totalCalories).toBe(540);
    expect(summary.calorieTargetDifference).toBe(-223);
    expect(summary.macroAverages).toEqual({ protein: 4.7, carbs: 10.7, fat: 1.6 });
    expect(summary.bestDay).toMatchObject({ date: '2026-04-07', calories: 160 });
    expect(summary.worstDay).toMatchObject({ date: '2026-04-06', calories: 380 });
  });
});
