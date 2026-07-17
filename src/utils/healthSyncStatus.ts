import type { HealthAutoSyncResult } from '@/services/health/HealthAutoSyncService';

const HEALTH_SYNC_DATE_TIME_OPTIONS: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
};

export function formatHealthSyncDateTime(isoString: string): string {
  return new Date(isoString).toLocaleString(undefined, HEALTH_SYNC_DATE_TIME_OPTIONS);
}

export function formatHealthSyncStatus(
  connected: boolean,
  lastSyncedAt: string | null,
  lastError: string | null
): string {
  if (lastError) return lastError;
  if (!connected) return 'Not connected.';
  if (lastSyncedAt) return `Synced ${formatHealthSyncDateTime(lastSyncedAt)}.`;
  return 'Ready to sync.';
}

export function formatManualHealthSyncResult(result: HealthAutoSyncResult): string {
  const errors = result.results
    .map((providerResult) => providerResult.error)
    .filter((error): error is string => Boolean(error));

  if (errors.length > 0) return `Health sync failed: ${errors.join(' ')}`;
  if (result.results.some((providerResult) => providerResult.imported)) {
    return 'Health data synced successfully.';
  }
  if (result.results.some((providerResult) => providerResult.attempted)) {
    return 'Health sync complete. No new calorie burn data found for today.';
  }
  return 'No connected health app is ready to sync.';
}
