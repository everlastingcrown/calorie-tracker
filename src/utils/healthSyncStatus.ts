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
