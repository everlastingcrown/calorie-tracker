import type { GoogleDriveSyncStatus } from '@/services/sync/GoogleDriveSyncService';
import type { OneDriveSyncStatus } from '@/services/sync/OneDriveSyncService';
import { formatEnergy, type UnitPreference } from '@/stores/preferencesStore';
import type { MacroTargetMode, Target } from '@/types';
import { approachForTarget, profileForTarget } from '@/utils/macroProfiles';

export type GoalField = 'calories' | 'protein' | 'carbs' | 'fat';

// Keep these as message keys so field names and sentence templates can be
// translated together when the rest of Settings gains locale-specific copy.
export const GOAL_SAVE_FEEDBACK_COPY = {
  fields: {
    calories: 'calories',
    protein: 'protein',
    carbs: 'carbs',
    fat: 'fat',
  } satisfies Record<GoalField, string>,
  updated: (fields: string) => `${fields} updated`,
  unchanged: 'No goal settings changed',
};

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function padTwo(value: number): string {
  return String(value).padStart(2, '0');
}

export function formatExportDate(isoString: string): string {
  const date = new Date(isoString);
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

function formatSyncDateTime(isoString: string): string {
  return new Date(isoString).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatSyncStatus(
  status: GoogleDriveSyncStatus | OneDriveSyncStatus,
  signedIn: boolean
): string {
  if (!signedIn) return 'Not connected.';
  if (status.state === 'pending') {
    const attemptedAt = 'lastAttemptedAt' in status ? status.lastAttemptedAt : null;
    if (!attemptedAt) return 'Sync pending.';
    const lastSuccess = status.lastSyncedAt
      ? ` Last synced ${formatSyncDateTime(status.lastSyncedAt)}.`
      : '';
    return `Syncing since ${formatSyncDateTime(attemptedAt)}.${lastSuccess}`;
  }
  if (status.state === 'conflict') return 'Choose which copy to keep.';
  if (status.state === 'error') {
    const message = status.lastError ?? 'Sync error.';
    const failedAt = 'lastFailedAt' in status ? status.lastFailedAt : null;
    if (!failedAt) return message;
    const lastSuccess = status.lastSyncedAt
      ? ` Last synced ${formatSyncDateTime(status.lastSyncedAt)}.`
      : '';
    return `${message} Failed ${formatSyncDateTime(failedAt)}.${lastSuccess}`;
  }
  if (status.lastSyncedAt) return `Synced ${formatSyncDateTime(status.lastSyncedAt)}.`;
  return 'Ready to sync.';
}

export function parseOptionalMacroTarget(value: string): number | null | undefined {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = parseFloat(trimmed);
  return !isNaN(parsed) && parsed > 0 ? parsed : undefined;
}

export function parseRequiredMacroPercent(value: string): number | undefined {
  const parsed = parseFloat(value.trim());
  return Number.isFinite(parsed) && parsed > 0 && parsed < 100 ? parsed : undefined;
}

export function macroTargetInputsForTarget(target: Target | null, mode: MacroTargetMode) {
  if (mode === 'percentage') {
    return {
      protein: target?.proteinPercent?.toString() ?? '',
      carbs: target?.carbsPercent?.toString() ?? '',
      fat: target?.fatPercent?.toString() ?? '',
    };
  }

  return {
    protein: target?.proteinG?.toString() ?? '',
    carbs: target?.carbsG?.toString() ?? '',
    fat: target?.fatG?.toString() ?? '',
  };
}

export function changedGoalFields(current: Target | null, next: Target): GoalField[] {
  const changed: GoalField[] = [];
  if (current?.calories !== next.calories) changed.push('calories');

  const mode = next.macroTargetMode ?? 'grams';
  const macroFields =
    mode === 'percentage'
      ? ([
          ['protein', 'proteinPercent'],
          ['carbs', 'carbsPercent'],
          ['fat', 'fatPercent'],
        ] as const)
      : ([
          ['protein', 'proteinG'],
          ['carbs', 'carbsG'],
          ['fat', 'fatG'],
        ] as const);

  for (const [field, property] of macroFields) {
    if ((current?.[property] ?? null) !== (next[property] ?? null)) changed.push(field);
  }

  return changed;
}

export function hasPendingGoalChanges(current: Target | null, next: Target): boolean {
  if (!current) return true;
  const approach = next.macroApproach ?? 'grams';
  if (
    current.calories !== next.calories ||
    approachForTarget(current) !== approach ||
    profileForTarget(current) !== next.macroProfile
  ) {
    return true;
  }

  if (
    approach === 'bodyweight' &&
    JSON.stringify(current.macroEditorState ?? null) !==
      JSON.stringify(next.macroEditorState ?? null)
  )
    return true;
  if (approach === 'none') return false;
  if (approach === 'percentage') {
    return (['proteinPercent', 'carbsPercent', 'fatPercent'] as const).some(
      (field) => (current[field] ?? null) !== (next[field] ?? null)
    );
  }
  if (approach === 'bodyweight') {
    if ((current.bodyWeightKg ?? null) !== (next.bodyWeightKg ?? null)) return true;
    if (
      (['proteinG', 'carbsG', 'fatG'] as const).some(
        (field) => (current[field] ?? null) !== (next[field] ?? null)
      )
    )
      return true;
    if (next.macroProfile === 'custom') {
      return (['proteinGPerKg', 'carbsGPerKg', 'fatGPerKg'] as const).some(
        (field) => (current[field] ?? null) !== (next[field] ?? null)
      );
    }
    return false;
  }
  return (['proteinG', 'carbsG', 'fatG'] as const).some(
    (field) => (current[field] ?? null) !== (next[field] ?? null)
  );
}

export function formatGoalSaveFeedback(fields: GoalField[], locale?: string): string {
  if (fields.length === 0) return GOAL_SAVE_FEEDBACK_COPY.unchanged;

  const labels = fields.map((field) => GOAL_SAVE_FEEDBACK_COPY.fields[field]);
  const formattedFields =
    typeof Intl.ListFormat === 'function'
      ? new Intl.ListFormat(locale, {
          style: 'long',
          type: 'conjunction',
        }).format(labels)
      : labels.length === 1
        ? labels[0]
        : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;
  const sentenceFields = formattedFields.replace(/^./, (character) => character.toUpperCase());
  return GOAL_SAVE_FEEDBACK_COPY.updated(sentenceFields);
}

export function parsePositiveNumber(value: string): number | null {
  const parsed = parseFloat(value.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function formatSignedDailyEnergy(value: number, units: UnitPreference): string {
  if (value === 0) return `${formatEnergy(0, units)}/day`;
  return `${value > 0 ? '+' : '-'}${formatEnergy(Math.abs(value), units)}/day`;
}
