import type { DiaryEntry, Food } from '@/types';

export interface DailyCalorieTotal {
  date: string;
  calories: number;
}

export interface PeriodSummary {
  averageCalories: number;
  totalCalories: number;
  loggedDays: number;
  streakDays: number;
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

export function getHistoryDateRange(entries: DiaryEntry[], today: string): string[] {
  if (entries.length === 0) return [today];

  const entryDates = entries.map((entry) => entry.date).sort();
  const startDate = entryDates[0];
  const endDate =
    entryDates[entryDates.length - 1] > today ? entryDates[entryDates.length - 1] : today;
  const dates: string[] = [];

  for (let date = startDate; date <= endDate; date = dateOffset(date, 1)) {
    dates.push(date);
  }

  return dates;
}

export function calculateDailyTotals(
  entries: DiaryEntry[],
  foods: Food[],
  dates: string[]
): DailyCalorieTotal[] {
  const foodMap = new Map(foods.map((food) => [food.id, food]));
  const totals = new Map(dates.map((date) => [date, 0]));

  for (const entry of entries) {
    if (!totals.has(entry.date)) continue;
    const food = foodMap.get(entry.foodId);
    if (!food) continue;
    const calories = Math.round((food.caloriesPer100g * entry.quantityG) / 100);
    totals.set(entry.date, (totals.get(entry.date) ?? 0) + calories);
  }

  return dates.map((date) => ({ date, calories: totals.get(date) ?? 0 }));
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
  const rows = [['Date', 'Calories'], ...dailyTotals.map((day) => [day.date, day.calories])];
  return `${rows.map((row) => row.map(csvCell).join(',')).join('\n')}\n`;
}
