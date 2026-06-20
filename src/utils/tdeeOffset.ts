import type { BurnEntry } from '@/types';
import { formatEnergy, type UnitPreference } from '@/stores/preferencesStore';

export interface BurnDisplayDetails {
  displayCalories: number;
  rawCalories: number;
  isSyncedTotal: boolean;
  interpolatedTdee: number | null;
  syncRatio: number | null;
  syncedAt: string | null;
  explanation: string | null;
}

function dateStart(date: string): Date {
  return new Date(`${date}T00:00:00`);
}

function dateEnd(date: string): Date {
  const end = dateStart(date);
  end.setDate(end.getDate() + 1);
  return end;
}

function fallbackSyncTime(entry: BurnEntry): string {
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
  const ratio = dayMs > 0 ? Math.min(1, Math.max(0, (sync - start) / dayMs)) : 1;

  return {
    calories: Math.round(Math.max(0, dailyTdee) * ratio),
    ratio,
  };
}

export function getBurnDisplayDetails(
  entry: BurnEntry,
  dailyTdee: number | null,
  units: UnitPreference = 'imperial'
): BurnDisplayDetails {
  const rawCalories = Math.round(entry.caloriesBurned);
  const isSyncedTotal = entry.sourceType === 'synced_total_calories';

  if (!isSyncedTotal) {
    return {
      displayCalories: rawCalories,
      rawCalories,
      isSyncedTotal: false,
      interpolatedTdee: null,
      syncRatio: null,
      syncedAt: entry.syncedAt ?? null,
      explanation: null,
    };
  }

  const syncedAt = entry.syncedAt ?? fallbackSyncTime(entry);
  if (dailyTdee === null || dailyTdee <= 0) {
    return {
      displayCalories: rawCalories,
      rawCalories,
      isSyncedTotal: true,
      interpolatedTdee: null,
      syncRatio: null,
      syncedAt,
      explanation: 'Set a daily target to compare synced total burn against estimated TDEE.',
    };
  }

  const interpolated = interpolateTdeeToSyncTime(dailyTdee, entry.date, syncedAt);
  const displayCalories = rawCalories - interpolated.calories;

  return {
    displayCalories,
    rawCalories,
    isSyncedTotal: true,
    interpolatedTdee: interpolated.calories,
    syncRatio: interpolated.ratio,
    syncedAt,
    explanation: `${formatEnergy(rawCalories, units)} synced total - ${formatEnergy(
      interpolated.calories,
      units
    )} estimated TDEE to sync time = ${formatEnergy(displayCalories, units)} offset.`,
  };
}

export function getDisplayBurnCalories(entry: BurnEntry, dailyTdee: number | null): number {
  return getBurnDisplayDetails(entry, dailyTdee).displayCalories;
}
