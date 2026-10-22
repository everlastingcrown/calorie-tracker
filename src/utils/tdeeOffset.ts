import type { BurnEntry, Target } from '@/types';
import { formatEnergy, type UnitPreference } from '@/stores/preferencesStore';
import { localDateString } from '@/utils/date';
import { getSyncedBurnParent } from '@/utils/burnEntries';
import {
  dateEnd,
  fallbackSyncTime,
  getBurnCalorieAdjustment,
  interpolateTdeeToSyncTime,
} from '@/utils/burnCalorieAdjustment';

export { getBurnCalorieAdjustment, interpolateTdeeToSyncTime } from '@/utils/burnCalorieAdjustment';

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

  const isFinalized = entry.date < localDateString(calculationTime);
  const baselineTime = isFinalized ? dateEnd(entry.date).toISOString() : syncedAt;
  const interpolated = interpolateTdeeToSyncTime(goalExcludedCalories, entry.date, baselineTime);
  const displayCalories = getBurnCalorieAdjustment(entry, goalExcludedCalories, calculationTime);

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
        label: isFinalized
          ? 'End-of-day goal-excluded target'
          : 'Goal-excluded target to sync time',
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

/** Explain why a recorded burn entry is excluded from the exercise category total. */
export function getBurnTargetExclusionNote(
  entry: BurnEntry,
  entries: BurnEntry[],
  goalExcludedCalories: number | null,
  reduceTargetForNegativeExercise: boolean,
  increaseTargetForPositiveExercise: boolean
): string | null {
  const parent = getSyncedBurnParent(entry, entries);
  const targetEntry = parent ?? entry;
  if (
    targetEntry.sourceType?.startsWith('synced_') &&
    getBurnTargetAdjustment(
      targetEntry,
      goalExcludedCalories,
      reduceTargetForNegativeExercise,
      increaseTargetForPositiveExercise
    ) === 0
  ) {
    return 'Does not count toward target';
  }
  return parent ? 'Included in daily total' : null;
}
