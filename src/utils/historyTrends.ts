import type {
  BurnEntry,
  ExerciseAdjustmentTotals,
  DailyBurnTotal,
  DailyNutritionTotal,
  DiaryEntry,
  Food,
} from '@/types';
import { dateOffset, formatLocalDate, parseLocalDate } from '@/utils/date';
import { isSyncedBurnChild } from '@/utils/burnEntries';
import { getBurnCalorieAdjustment } from '@/utils/tdeeOffset';
import { addExerciseAdjustment, getEnabledExerciseAdjustment } from '@/utils/burnCalorieAdjustment';
import { getExerciseAdjustedCalorieTargetProgress } from '@/utils/calorieTargets';
import { createCsvDialect } from '@/services/export/csvFormatting';

export { dateOffset } from '@/utils/date';

export interface DailyCalorieTotal {
  date: string;
  calories: number;
  consumedCalories?: number;
  burnedCalories?: number;
  exerciseAdjustments?: ExerciseAdjustmentTotals;
  hasFoodEntries?: boolean;
  hasSyncedTotalCalories?: boolean;
}

export interface DailyCalorieTarget {
  date: string;
  calories: number;
}

export interface PeriodSummary {
  averageCalories: number;
  totalCalories: number;
  loggedDays: number;
  streakDays: number;
}

export interface WeeklyNutritionDay {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  hasFoodEntries: boolean;
}

export interface WeeklyNutritionSummary {
  days: WeeklyNutritionDay[];
  totalCalories: number;
  averageCalories: number;
  calorieTargetDifference: number | null;
  macroAverages: {
    protein: number;
    carbs: number;
    fat: number;
  };
  macroPercentages: {
    protein: number;
    carbs: number;
    fat: number;
  };
}

export function getHistoryDayConsumedCalories(day: DailyCalorieTotal): number {
  return day.consumedCalories ?? day.calories;
}

export function getDateRange(endDate: string, days: number): string[] {
  const dates: string[] = [];
  for (let i = Math.max(1, days) - 1; i >= 0; i--) {
    dates.push(dateOffset(endDate, -i));
  }
  return dates;
}

export function getHistoryTrendDateRange(
  period: 'week' | 'month',
  monthAnchor: string,
  weeklySummaryDates: string[]
): string[] {
  return period === 'week' ? weeklySummaryDates : getMonthDateRange(monthAnchor);
}

export function monthOffset(anchorDate: string, months: number): string {
  const anchor = parseLocalDate(anchorDate);
  return formatLocalDate(new Date(anchor.getFullYear(), anchor.getMonth() + months, 1));
}

export function getMonthlyTrendDates(anchorDate: string, months = 6): string[] {
  return Array.from({ length: months }, (_, index) =>
    getMonthDateRange(monthOffset(anchorDate, index - months + 1))
  ).flat();
}

export function aggregateMonthlyTrend(
  days: DailyCalorieTotal[],
  targets: DailyCalorieTarget[]
): { totals: DailyCalorieTotal[]; targets: DailyCalorieTarget[] } {
  const months = new Map<
    string,
    { calories: number; loggedDays: number; target: number; targetDays: number }
  >();
  const targetByDate = new Map(targets.map((target) => [target.date, target.calories]));
  for (const day of days) {
    const month = `${day.date.slice(0, 7)}-01`;
    const aggregate = months.get(month) ?? { calories: 0, loggedDays: 0, target: 0, targetDays: 0 };
    if (day.hasFoodEntries) {
      aggregate.calories += getHistoryDayConsumedCalories(day);
      aggregate.loggedDays++;
    }
    const target = targetByDate.get(day.date);
    if (target !== undefined) {
      aggregate.target += target;
      aggregate.targetDays++;
    }
    months.set(month, aggregate);
  }
  return {
    totals: [...months].map(([date, month]) => ({
      date,
      calories: month.loggedDays ? Math.round(month.calories / month.loggedDays) : 0,
      hasFoodEntries: month.loggedDays > 0,
    })),
    targets: [...months].flatMap(([date, month]) =>
      month.targetDays ? [{ date, calories: Math.round(month.target / month.targetDays) }] : []
    ),
  };
}

export function getWeekDateRange(anchorDate: string): string[] {
  const anchor = parseLocalDate(anchorDate);
  const day = anchor.getDay();
  anchor.setDate(anchor.getDate() - day);
  return getDateRange(dateOffset(formatLocalDate(anchor), 6), 7);
}

export function getMonthDateRange(anchorDate: string): string[] {
  const anchor = parseLocalDate(anchorDate);
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  const dates: string[] = [];
  for (const d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) {
    dates.push(formatLocalDate(d));
  }
  return dates;
}

export function getHistoryDateRange(
  entries: DiaryEntry[],
  today: string,
  burnEntries: BurnEntry[] = []
): string[] {
  if (entries.length === 0 && burnEntries.length === 0) return [today];

  const entryDates = [
    ...entries.map((entry) => entry.date),
    ...burnEntries.map((entry) => entry.date),
  ].sort();
  const startDate = entryDates[0];
  const endDate =
    entryDates[entryDates.length - 1] > today ? entryDates[entryDates.length - 1] : today;
  const dates: string[] = [];

  for (let date = startDate; date <= endDate; date = dateOffset(date, 1)) {
    dates.push(date);
  }

  return dates;
}

export function getHistoryDateRangeFromDates(entryDates: string[], today: string): string[] {
  if (entryDates.length === 0) return [today];

  const sortedDates = [...entryDates].sort();
  const startDate = sortedDates[0];
  const endDate =
    sortedDates[sortedDates.length - 1] > today ? sortedDates[sortedDates.length - 1] : today;
  const dates: string[] = [];

  for (let date = startDate; date <= endDate; date = dateOffset(date, 1)) {
    dates.push(date);
  }

  return dates;
}

export function calculateDailyTotals(
  entries: DiaryEntry[],
  foods: Food[],
  burnEntries: BurnEntry[],
  dates: string[],
  getGoalExcludedCalories: (date: string) => number | null = () => null,
  calculationTime = new Date()
): DailyCalorieTotal[] {
  const foodMap = new Map(foods.map((food) => [food.id, food]));
  const consumedTotals = new Map(dates.map((date) => [date, 0]));
  const burnedTotals = new Map(dates.map((date) => [date, 0]));
  const exerciseTotals = new Map(
    dates.map((date) => [date, { manual: 0, positiveHealth: 0, negativeHealth: 0 }])
  );
  const datesWithFoodEntries = new Set(
    entries.filter((entry) => consumedTotals.has(entry.date)).map((entry) => entry.date)
  );
  const datesWithSyncedTotal = new Set(
    burnEntries
      .filter((entry) => entry.sourceType === 'synced_total_calories')
      .map((entry) => entry.date)
  );

  for (const entry of entries) {
    if (!consumedTotals.has(entry.date)) continue;
    const food = foodMap.get(entry.foodId);
    if (!food) continue;
    const calories = Math.round((food.caloriesPer100g * entry.quantityG) / 100);
    consumedTotals.set(entry.date, (consumedTotals.get(entry.date) ?? 0) + calories);
  }

  for (const entry of burnEntries) {
    if (!burnedTotals.has(entry.date)) continue;
    if (isSyncedBurnChild(entry, burnEntries)) continue;
    const adjustment = Math.round(
      getBurnCalorieAdjustment(entry, getGoalExcludedCalories(entry.date), calculationTime)
    );
    burnedTotals.set(entry.date, (burnedTotals.get(entry.date) ?? 0) + adjustment);
    addExerciseAdjustment(exerciseTotals.get(entry.date)!, entry, adjustment);
  }

  return dates.map((date) => {
    const consumedCalories = consumedTotals.get(date) ?? 0;
    const burnedCalories = burnedTotals.get(date) ?? 0;
    return {
      date,
      calories: consumedCalories - burnedCalories,
      consumedCalories,
      burnedCalories,
      exerciseAdjustments: exerciseTotals.get(date),
      hasFoodEntries: datesWithFoodEntries.has(date),
      ...(datesWithSyncedTotal.has(date) ? { hasSyncedTotalCalories: true } : {}),
    };
  });
}

export function calculateDailyTotalsFromAggregates(
  nutritionTotals: DailyNutritionTotal[],
  burnTotals: DailyBurnTotal[],
  dates: string[]
): DailyCalorieTotal[] {
  const consumedTotals = new Map(nutritionTotals.map((entry) => [entry.date, entry.calories]));
  const burnedTotals = new Map(burnTotals.map((entry) => [entry.date, entry.caloriesBurned]));
  const exerciseTotals = new Map(
    burnTotals.map((entry) => [entry.date, entry.exerciseAdjustments])
  );
  const datesWithSyncedTotal = new Set(
    burnTotals.filter((entry) => entry.hasSyncedTotalCalories).map((entry) => entry.date)
  );

  return dates.map((date) => {
    const consumedCalories = consumedTotals.get(date) ?? 0;
    const burnedCalories = burnedTotals.get(date) ?? 0;
    return {
      date,
      calories: consumedCalories - burnedCalories,
      consumedCalories,
      burnedCalories,
      ...(exerciseTotals.get(date) ? { exerciseAdjustments: exerciseTotals.get(date) } : {}),
      hasFoodEntries: consumedTotals.has(date),
      ...(datesWithSyncedTotal.has(date) ? { hasSyncedTotalCalories: true } : {}),
    };
  });
}

export function getExerciseAdjustedTargets(
  dailyTotals: DailyCalorieTotal[],
  getBaseTarget: (date: string) => number | null,
  reduceTargetForNegativeExercise = true,
  increaseTargetForPositiveExercise = true
): DailyCalorieTarget[] {
  return dailyTotals.flatMap((day) => {
    const baseTarget = getBaseTarget(day.date);
    if (baseTarget === null) return [];
    return [
      {
        date: day.date,
        calories: getExerciseAdjustedCalorieTargetProgress(
          0,
          baseTarget,
          day.exerciseAdjustments
            ? getEnabledExerciseAdjustment(
                day.exerciseAdjustments,
                reduceTargetForNegativeExercise,
                increaseTargetForPositiveExercise
              )
            : (day.burnedCalories ?? 0),
          day.exerciseAdjustments ? true : reduceTargetForNegativeExercise,
          day.exerciseAdjustments ? true : increaseTargetForPositiveExercise,
          day.hasSyncedTotalCalories
        ).adjustedBudget,
      },
    ];
  });
}

function roundGram(value: number): number {
  return Math.round(value * 10) / 10;
}

function calculateMacroPercentages(totals: { protein: number; carbs: number; fat: number }): {
  protein: number;
  carbs: number;
  fat: number;
} {
  const proteinCalories = totals.protein * 4;
  const carbsCalories = totals.carbs * 4;
  const fatCalories = totals.fat * 9;
  const totalMacroCalories = proteinCalories + carbsCalories + fatCalories;
  if (totalMacroCalories <= 0) return { protein: 0, carbs: 0, fat: 0 };
  const protein = Math.round((proteinCalories / totalMacroCalories) * 100);
  const carbs = Math.round((carbsCalories / totalMacroCalories) * 100);
  return {
    protein,
    carbs,
    fat: Math.max(0, 100 - protein - carbs),
  };
}

export function summarizeWeeklyNutrition(
  entries: DiaryEntry[],
  foods: Food[],
  dates: string[],
  targetCalories: number | null
): WeeklyNutritionSummary {
  const foodMap = new Map(foods.map((food) => [food.id, food]));
  const dayMap = new Map<string, WeeklyNutritionDay>(
    dates.map((date) => [
      date,
      { date, calories: 0, protein: 0, carbs: 0, fat: 0, hasFoodEntries: false },
    ])
  );

  for (const entry of entries) {
    const day = dayMap.get(entry.date);
    const food = foodMap.get(entry.foodId);
    if (!day) continue;
    day.hasFoodEntries = true;
    if (!food) continue;

    const scale = entry.quantityG / 100;
    day.calories += Math.round(food.caloriesPer100g * scale);
    day.protein = roundGram(day.protein + (food.proteinPer100g ?? 0) * scale);
    day.carbs = roundGram(day.carbs + (food.carbsPer100g ?? 0) * scale);
    day.fat = roundGram(day.fat + (food.fatPer100g ?? 0) * scale);
  }

  const days = dates.map(
    (date) =>
      dayMap.get(date) ?? {
        date,
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        hasFoodEntries: false,
      }
  );
  const totalCalories = days.reduce((sum, day) => sum + day.calories, 0);
  const totals = days.reduce(
    (sum, day) => ({
      protein: roundGram(sum.protein + day.protein),
      carbs: roundGram(sum.carbs + day.carbs),
      fat: roundGram(sum.fat + day.fat),
    }),
    { protein: 0, carbs: 0, fat: 0 }
  );
  const loggedDays = days.filter((day) => day.hasFoodEntries);
  const loggedDayCount = loggedDays.length;
  const averageCalories =
    loggedDayCount === 0 ? 0 : Math.max(0, Math.round(totalCalories / loggedDayCount));

  return {
    days,
    totalCalories,
    averageCalories,
    calorieTargetDifference: targetCalories === null ? null : averageCalories - targetCalories,
    macroAverages: {
      protein: roundGram(totals.protein / Math.max(loggedDayCount, 1)),
      carbs: roundGram(totals.carbs / Math.max(loggedDayCount, 1)),
      fat: roundGram(totals.fat / Math.max(loggedDayCount, 1)),
    },
    macroPercentages: calculateMacroPercentages(totals),
  };
}

export function summarizeWeeklyNutritionFromAggregates(
  nutritionTotals: DailyNutritionTotal[],
  dates: string[],
  targetCalories: number | null
): WeeklyNutritionSummary {
  const nutritionMap = new Map(nutritionTotals.map((day) => [day.date, day]));
  const days = dates.map((date) => {
    const day = nutritionMap.get(date);
    return {
      date,
      calories: day?.calories ?? 0,
      protein: day?.protein ?? 0,
      carbs: day?.carbs ?? 0,
      fat: day?.fat ?? 0,
      hasFoodEntries: nutritionMap.has(date),
    };
  });
  const totalCalories = days.reduce((sum, day) => sum + day.calories, 0);
  const totals = days.reduce(
    (sum, day) => ({
      protein: roundGram(sum.protein + day.protein),
      carbs: roundGram(sum.carbs + day.carbs),
      fat: roundGram(sum.fat + day.fat),
    }),
    { protein: 0, carbs: 0, fat: 0 }
  );
  const loggedDays = days.filter((day) => day.hasFoodEntries);
  const loggedDayCount = loggedDays.length;
  const averageCalories =
    loggedDayCount === 0 ? 0 : Math.max(0, Math.round(totalCalories / loggedDayCount));

  return {
    days,
    totalCalories,
    averageCalories,
    calorieTargetDifference: targetCalories === null ? null : averageCalories - targetCalories,
    macroAverages: {
      protein: roundGram(totals.protein / Math.max(loggedDayCount, 1)),
      carbs: roundGram(totals.carbs / Math.max(loggedDayCount, 1)),
      fat: roundGram(totals.fat / Math.max(loggedDayCount, 1)),
    },
    macroPercentages: calculateMacroPercentages(totals),
  };
}

export function calculateStreakDays(
  dailyTotals: DailyCalorieTotal[],
  targetCalories: number | null
): number {
  if (!targetCalories || targetCalories <= 0) return 0;

  let streak = 0;
  for (let i = dailyTotals.length - 1; i >= 0; i--) {
    const calories = dailyTotals[i].calories;
    if (calories > 0 && calories <= targetCalories) {
      streak += 1;
      continue;
    }
    break;
  }
  return streak;
}

export function summarizePeriod(
  dailyTotals: DailyCalorieTotal[],
  targetCalories: number | null
): PeriodSummary {
  const loggedTotals = dailyTotals.filter(
    (day) => day.hasFoodEntries ?? (day.consumedCalories ?? day.calories) > 0
  );
  const loggedDays = loggedTotals.length;
  const totalCalories = loggedTotals.reduce((sum, day) => sum + day.calories, 0);
  const averageCalories =
    loggedDays === 0 ? 0 : Math.max(0, Math.round(totalCalories / loggedDays));

  return {
    averageCalories,
    totalCalories,
    loggedDays,
    streakDays: calculateStreakDays(dailyTotals, targetCalories),
  };
}

export function buildHistoryCsv(dailyTotals: DailyCalorieTotal[], locale?: string): string {
  const { cell, delimiter } = createCsvDialect(locale);
  const rows = [
    ['Date', 'Consumed Calories', 'Exercise Calories Burned', 'Net Calories'],
    ...dailyTotals.map((day) => [
      day.date,
      day.consumedCalories ?? day.calories,
      day.burnedCalories ?? 0,
      day.calories,
    ]),
  ];
  return `${rows.map((row) => row.map(cell).join(delimiter)).join('\r\n')}\r\n`;
}
