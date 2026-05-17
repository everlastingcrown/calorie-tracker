export type CalorieTargetStatus = 'on_track' | 'approaching' | 'over';

export interface CalorieTargetProgress {
  status: CalorieTargetStatus;
  consumed: number;
  target: number;
  remaining: number;
  ratio: number;
  percent: number;
}

export function getCalorieTargetProgress(
  consumedCalories: number,
  targetCalories: number
): CalorieTargetProgress {
  const consumed = Math.max(0, Math.round(consumedCalories));
  const target = Math.max(1, Math.round(targetCalories));
  const ratio = consumed / target;
  const remaining = target - consumed;

  let status: CalorieTargetStatus = 'on_track';
  if (ratio > 1) {
    status = 'over';
  } else if (ratio >= 0.8) {
    status = 'approaching';
  }

  return {
    status,
    consumed,
    target,
    remaining,
    ratio,
    percent: Math.round(ratio * 100),
  };
}

export function getWeeklyAverageCalories(dailyTotals: number[]): number {
  if (dailyTotals.length === 0) return 0;
  const total = dailyTotals.reduce((sum, calories) => sum + calories, 0);
  return Math.round(total / dailyTotals.length);
}
