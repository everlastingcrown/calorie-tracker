import type { GoogleDriveSyncStatus } from '@/services/sync/GoogleDriveSyncService';
import type { OneDriveSyncStatus } from '@/services/sync/OneDriveSyncService';
import { formatEnergy, type UnitPreference } from '@/stores/preferencesStore';
import type { MacroTargetMode, Target } from '@/types';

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

export function parsePositiveNumber(value: string): number | null {
  const parsed = parseFloat(value.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function formatSignedDailyEnergy(value: number, units: UnitPreference): string {
  if (value === 0) return `${formatEnergy(0, units)}/day`;
  return `${value > 0 ? '+' : '-'}${formatEnergy(Math.abs(value), units)}/day`;
}
