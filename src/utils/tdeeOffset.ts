import type { BurnEntry, Target } from '@/types';
import { formatEnergy, type UnitPreference } from '@/stores/preferencesStore';
import { localDateString } from '@/utils/date';

/** The saved target without its intentional weight-loss/gain effect. */
export function getGoalExcludedTargetCalories(target: Target | null): number | null {
  return target ? target.calories - (target.goalAdjustmentCalories ?? 0) : null;
}

export interface BurnDisplayDetails {
  displayCalories: number;
  rawCalories: number;
  isSyncedTotal: boolean;
  interpolatedTdee: number | null;
  syncRatio: number | null;
  syncedAt: string | null;
  calculationDate: string;
  sourceName: string | null;
  explanation: string | null;
  breakdown: Array<{ label: string; value: string }>;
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

function syncDetailBreakdown(
  entry: BurnEntry,
  units: UnitPreference
): Array<{ label: string; value: string }> {
  return (entry.syncDetails ?? []).flatMap((detail, index) => {
    const prefix = `Synced record ${index + 1}`;
    return [
      { label: `${prefix} type`, value: detail.recordType },
      ...(detail.startTime ? [{ label: `${prefix} start time`, value: detail.startTime }] : []),
      ...(detail.endTime ? [{ label: `${prefix} end time`, value: detail.endTime }] : []),
      ...(typeof detail.calories === 'number'
        ? [{ label: `${prefix} calories`, value: formatEnergy(detail.calories, units) }]
        : []),
      ...(detail.source ? [{ label: `${prefix} source`, value: detail.source }] : []),
      ...(detail.modifiedAt
        ? [{ label: `${prefix} modified time`, value: detail.modifiedAt }]
        : []),
      { label: `${prefix} used`, value: detail.usedInImport ? 'Yes' : 'No' },
    ];
  });
}

function burnRecordType(entry: BurnEntry): string {
  if (entry.sourceType === 'synced_active_calories') return 'Active calories';
  if (entry.sourceType === 'synced_total_calories') return 'Total calories';
  return 'Manual exercise';
}

function burnDuration(entry: BurnEntry): string {
  if (entry.durationMinutes > 0) return `${entry.durationMinutes} min`;
  return entry.sourceType?.startsWith('synced_') ? 'Not provided' : '0 min';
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

export function getBurnDisplayDetails(
  entry: BurnEntry,
  goalExcludedCalories: number | null,
  units: UnitPreference = 'imperial',
  calculationTime = new Date()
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
      calculationDate: entry.date,
      sourceName: entry.sourceName ?? null,
      explanation: null,
      breakdown: [
        { label: 'Entry date', value: entry.date },
        { label: 'Type', value: burnRecordType(entry) },
        { label: 'Calories burned', value: formatEnergy(rawCalories, units) },
        { label: 'Duration', value: burnDuration(entry) },
        { label: 'Source', value: entry.sourceName ?? 'Manual' },
        ...syncDetailBreakdown(entry, units),
      ],
    };
  }

  const syncedAt = entry.syncedAt ?? fallbackSyncTime(entry);
  const syncedTotalCalories = Math.abs(rawCalories);
  if (goalExcludedCalories === null || goalExcludedCalories <= 0) {
    return {
      displayCalories: rawCalories,
      rawCalories,
      isSyncedTotal: true,
      interpolatedTdee: null,
      syncRatio: null,
      syncedAt,
      calculationDate: entry.date,
      sourceName: entry.sourceName ?? null,
      explanation: 'Set a calorie target to compare synced total burn against your target.',
      breakdown: [
        { label: 'Source', value: entry.sourceName ?? 'Health sync' },
        { label: 'Type', value: burnRecordType(entry) },
        { label: 'Duration', value: burnDuration(entry) },
        { label: 'Synced total burn', value: formatEnergy(syncedTotalCalories, units) },
        { label: 'Calculation date', value: entry.date },
        { label: 'Source sync time', value: syncedAt },
        { label: 'Goal-excluded target', value: 'Not set' },
        ...syncDetailBreakdown(entry, units),
      ],
    };
  }

  const baselineTime =
    entry.date < localDateString(calculationTime) ? dateEnd(entry.date).toISOString() : syncedAt;
  const interpolated = interpolateTdeeToSyncTime(goalExcludedCalories, entry.date, baselineTime);
  const displayCalories = syncedTotalCalories - interpolated.calories;

  return {
    displayCalories,
    rawCalories,
    isSyncedTotal: true,
    interpolatedTdee: interpolated.calories,
    syncRatio: interpolated.ratio,
    syncedAt,
    calculationDate: entry.date,
    sourceName: entry.sourceName ?? null,
    explanation: `${formatEnergy(syncedTotalCalories, units)} synced total - ${formatEnergy(
      interpolated.calories,
      units
    )} interpolated goal-excluded target = ${formatEnergy(displayCalories, units)} offset.`,
    breakdown: [
      { label: 'Source', value: entry.sourceName ?? 'Health sync' },
      { label: 'Type', value: burnRecordType(entry) },
      { label: 'Duration', value: burnDuration(entry) },
      { label: 'Synced total burn', value: formatEnergy(syncedTotalCalories, units) },
      {
        label: 'Goal-excluded target to sync time',
        value: formatEnergy(interpolated.calories, units),
      },
      { label: 'Calculation date', value: entry.date },
      { label: 'Source sync time', value: syncedAt },
      {
        label: 'Calories relative to goal-excluded target',
        value: formatEnergy(displayCalories, units),
      },
      { label: 'Displayed offset', value: formatEnergy(displayCalories, units) },
      ...syncDetailBreakdown(entry, units),
    ],
  };
}

export function getDisplayBurnCalories(
  entry: BurnEntry,
  goalExcludedCalories: number | null,
  calculationTime = new Date()
): number {
  return getBurnDisplayDetails(entry, goalExcludedCalories, 'imperial', calculationTime)
    .displayCalories;
}

/** Returns the exercise adjustment applied to the diary target. */
export function getBurnTargetAdjustment(
  entry: BurnEntry,
  goalExcludedCalories: number | null,
  reduceTargetForNegativeExercise: boolean,
  increaseTargetForPositiveExercise: boolean,
  calculationTime = new Date()
): number {
  const displayCalories = getDisplayBurnCalories(entry, goalExcludedCalories, calculationTime);
  if (entry.sourceType === 'synced_total_calories') {
    if (displayCalories < 0) return reduceTargetForNegativeExercise ? displayCalories : 0;
    return increaseTargetForPositiveExercise ? displayCalories : 0;
  }
  if (entry.sourceType === 'synced_active_calories') {
    return increaseTargetForPositiveExercise ? Math.abs(displayCalories) : 0;
  }
  return Math.max(0, displayCalories);
}

/** Returns the signed burn adjustment used by net-calorie math and history. */
export function getBurnCalorieAdjustment(
  entry: BurnEntry,
  goalExcludedCalories: number | null,
  calculationTime = new Date()
): number {
  const displayCalories = getDisplayBurnCalories(entry, goalExcludedCalories, calculationTime);
  if (entry.sourceType === 'synced_total_calories') return displayCalories;
  return entry.sourceType === 'synced_active_calories'
    ? Math.abs(displayCalories)
    : Math.max(0, displayCalories);
}
