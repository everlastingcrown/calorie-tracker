import type { BurnEntry } from '@/types';

function sameSyncedSource(left: BurnEntry, right: BurnEntry): boolean {
  return (
    Boolean(left.sourceName) &&
    left.sourceName?.trim().toLowerCase() === right.sourceName?.trim().toLowerCase()
  );
}

export function getSyncedBurnParent(entry: BurnEntry, entries: BurnEntry[]): BurnEntry | null {
  if (entry.sourceType !== 'synced_active_calories') return null;

  return (
    entries.find(
      (candidate) =>
        candidate.sourceType === 'synced_total_calories' &&
        candidate.date === entry.date &&
        sameSyncedSource(candidate, entry)
    ) ?? null
  );
}

export function isSyncedBurnChild(entry: BurnEntry, entries: BurnEntry[]): boolean {
  return getSyncedBurnParent(entry, entries) !== null;
}

export function orderBurnEntriesWithSyncedChildren(entries: BurnEntry[]): BurnEntry[] {
  const newestFirst = (left: BurnEntry, right: BurnEntry) =>
    right.createdAt.localeCompare(left.createdAt);
  const roots = entries.filter((entry) => !isSyncedBurnChild(entry, entries)).sort(newestFirst);

  return roots.flatMap((root) => [
    root,
    ...entries
      .filter((entry) => getSyncedBurnParent(entry, entries)?.id === root.id)
      .sort(newestFirst),
  ]);
}
