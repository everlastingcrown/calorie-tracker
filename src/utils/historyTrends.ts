import type { BurnEntry, DailyBurnTotal, DailyNutritionTotal, DiaryEntry, Food } from '@/types';

export interface DailyCalorieTotal {
  date: string;
  calories: number;
  consumedCalories?: number;
  burnedCalories?: number;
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
  bestDay: WeeklyNutritionDay | null;
  worstDay: WeeklyNutritionDay | null;
}

function toDate(date: string): Date {
  return new Date(`${date}T00:00:00`);
}

function formatDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function dateOffset(date: string, days: number): string {
  const d = toDate(date);
  d.setDate(d.getDate() + days);
  return formatDate(d);
}

export function getDateRange(endDate: string, days: number): string[] {
  const dates: string[] = [];
  for (let i = Math.max(1, days) - 1; i >= 0; i--) {
    dates.push(dateOffset(endDate, -i));
  }
  return dates;
}

export function getWeekDateRange(anchorDate: string): string[] {
  const anchor = toDate(anchorDate);
  const day = anchor.getDay();
  anchor.setDate(anchor.getDate() - day);
  return getDateRange(dateOffset(formatDate(anchor), 6), 7);
}

export function getMonthDateRange(anchorDate: string): string[] {
  const anchor = toDate(anchorDate);
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const last = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0);
  const dates: string[] = [];
  for (const d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) {
    dates.push(formatDate(d));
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
  dates: string[]
): DailyCalorieTotal[] {
  const foodMap = new Map(foods.map((food) => [food.id, food]));
  const consumedTotals = new Map(dates.map((date) => [date, 0]));
  const burnedTotals = new Map(dates.map((date) => [date, 0]));

  for (const entry of entries) {
    if (!consumedTotals.has(entry.date)) continue;
    const food = foodMap.get(entry.foodId);
    if (!food) continue;
    const calories = Math.round((food.caloriesPer100g * entry.quantityG) / 100);
    consumedTotals.set(entry.date, (consumedTotals.get(entry.date) ?? 0) + calories);
  }

  for (const entry of burnEntries) {
    if (!burnedTotals.has(entry.date)) continue;
    burnedTotals.set(
      entry.date,
      (burnedTotals.get(entry.date) ?? 0) + Math.round(entry.caloriesBurned)
    );
  }

  return dates.map((date) => {
    const consumedCalories = consumedTotals.get(date) ?? 0;
    const burnedCalories = burnedTotals.get(date) ?? 0;
    return {
      date,
      calories: consumedCalories - burnedCalories,
      consumedCalories,
      burnedCalories,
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

  return dates.map((date) => {
    const consumedCalories = consumedTotals.get(date) ?? 0;
    const burnedCalories = burnedTotals.get(date) ?? 0;
    return {
      date,
      calories: consumedCalories - burnedCalories,
      consumedCalories,
      burnedCalories,
    };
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
    dates.map((date) => [date, { date, calories: 0, protein: 0, carbs: 0, fat: 0 }])
  );

  for (const entry of entries) {
    const day = dayMap.get(entry.date);
    const food = foodMap.get(entry.foodId);
    if (!day || !food) continue;

    const scale = entry.quantityG / 100;
    day.calories += Math.round(food.caloriesPer100g * scale);
    if (food.source !== 'quick_add') {
      day.protein = roundGram(day.protein + food.proteinPer100g * scale);
      day.carbs = roundGram(day.carbs + food.carbsPer100g * scale);
      day.fat = roundGram(day.fat + food.fatPer100g * scale);
    }
  }

  const days = dates.map(
    (date) => dayMap.get(date) ?? { date, calories: 0, protein: 0, carbs: 0, fat: 0 }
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
  const loggedDays = days.filter((day) => day.calories > 0);
  const sortedLoggedDays = [...loggedDays].sort(
    (a, b) => a.calories - b.calories || a.date.localeCompare(b.date)
  );
  const averageCalories = Math.round(totalCalories / Math.max(days.length, 1));

  return {
    days,
    totalCalories,
    averageCalories,
    calorieTargetDifference: targetCalories === null ? null : averageCalories - targetCalories,
    macroAverages: {
      protein: roundGram(totals.protein / Math.max(days.length, 1)),
      carbs: roundGram(totals.carbs / Math.max(days.length, 1)),
      fat: roundGram(totals.fat / Math.max(days.length, 1)),
    },
    macroPercentages: calculateMacroPercentages(totals),
    bestDay: sortedLoggedDays[0] ?? null,
    worstDay: sortedLoggedDays[sortedLoggedDays.length - 1] ?? null,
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
  const loggedDays = days.filter((day) => day.calories > 0);
  const sortedLoggedDays = [...loggedDays].sort(
    (a, b) => a.calories - b.calories || a.date.localeCompare(b.date)
  );
  const averageCalories = Math.round(totalCalories / Math.max(days.length, 1));

  return {
    days,
    totalCalories,
    averageCalories,
    calorieTargetDifference: targetCalories === null ? null : averageCalories - targetCalories,
    macroAverages: {
      protein: roundGram(totals.protein / Math.max(days.length, 1)),
      carbs: roundGram(totals.carbs / Math.max(days.length, 1)),
      fat: roundGram(totals.fat / Math.max(days.length, 1)),
    },
    macroPercentages: calculateMacroPercentages(totals),
    bestDay: sortedLoggedDays[0] ?? null,
    worstDay: sortedLoggedDays[sortedLoggedDays.length - 1] ?? null,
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
  const totalCalories = dailyTotals.reduce((sum, day) => sum + day.calories, 0);
  const loggedDays = dailyTotals.filter((day) => day.calories > 0).length;
  const averageCalories =
    dailyTotals.length === 0 ? 0 : Math.round(totalCalories / dailyTotals.length);

  return {
    averageCalories,
    totalCalories,
    loggedDays,
    streakDays: calculateStreakDays(dailyTotals, targetCalories),
  };
}

function csvCell(value: string | number): string {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildHistoryCsv(dailyTotals: DailyCalorieTotal[]): string {
  const rows = [
    ['Date', 'Consumed Calories', 'Exercise Calories Burned', 'Net Calories'],
    ...dailyTotals.map((day) => [
      day.date,
      day.consumedCalories ?? day.calories,
      day.burnedCalories ?? 0,
      day.calories,
    ]),
  ];
  return `${rows.map((row) => row.map(csvCell).join(',')).join('\n')}\n`;
}
