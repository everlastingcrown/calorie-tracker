import type { BurnEntry, ExerciseAdjustmentTotals } from '@/types';
import { localDateString } from '@/utils/date';

function dateStart(date: string): Date {
  return new Date(`${date}T00:00:00`);
}

export function dateEnd(date: string): Date {
  const end = dateStart(date);
  end.setDate(end.getDate() + 1);
  return end;
}

export function fallbackSyncTime(entry: BurnEntry): string {
  const parsedCreatedAt = new Date(entry.createdAt);
  if (!Number.isNaN(parsedCreatedAt.getTime())) return entry.createdAt;
  return dateEnd(entry.date).toISOString();
}

export function interpolateTdeeToSyncTime(
  dailyTdee: number,
  date: string,
  syncedAt: string
): { calories: number; ratio: number } {
  const start = dateStart(date).getTime();
  const end = dateEnd(date).getTime();
  const sync = new Date(syncedAt).getTime();
  const dayMs = end - start;
  const ratio =
    dayMs > 0 && Number.isFinite(sync) ? Math.min(1, Math.max(0, (sync - start) / dayMs)) : 1;

  return {
    calories: Math.round(Math.max(0, dailyTdee) * ratio),
    ratio,
  };
}

/** Signed burn adjustment shared by diary net calories and history targets. */
export function getBurnCalorieAdjustment(
  entry: BurnEntry,
  goalExcludedCalories: number | null,
  calculationTime = new Date()
): number {
  const rawCalories = Math.round(entry.caloriesBurned);
  if (entry.sourceType === 'synced_total_calories') {
    if (goalExcludedCalories === null || goalExcludedCalories <= 0) return rawCalories;
    const syncedAt = entry.syncedAt ?? fallbackSyncTime(entry);
    const baselineTime =
      entry.date < localDateString(calculationTime) ? dateEnd(entry.date).toISOString() : syncedAt;
    return (
      Math.abs(rawCalories) -
      interpolateTdeeToSyncTime(goalExcludedCalories, entry.date, baselineTime).calories
    );
  }
  return entry.sourceType === 'synced_active_calories'
    ? Math.abs(rawCalories)
    : Math.max(0, rawCalories);
}

export function addExerciseAdjustment(
  totals: ExerciseAdjustmentTotals,
  entry: BurnEntry,
  adjustment: number
): void {
  if (
    entry.sourceType === 'synced_total_calories' ||
    entry.sourceType === 'synced_active_calories'
  ) {
    if (adjustment < 0) totals.negativeHealth += adjustment;
    else totals.positiveHealth += adjustment;
  } else {
    totals.manual += Math.max(0, adjustment);
  }
}

export function getEnabledExerciseAdjustment(
  totals: ExerciseAdjustmentTotals,
  reduce: boolean,
  increase: boolean
): number {
  return (
    totals.manual + (increase ? totals.positiveHealth : 0) + (reduce ? totals.negativeHealth : 0)
  );
}
