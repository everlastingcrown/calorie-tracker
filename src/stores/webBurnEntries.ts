import type { BurnEntry } from '@/types';
import {
  clearWebStorageKeyForTests,
  readWebStorageArray,
  writeWebStorageArray,
} from '@/stores/webStorage';

const STORAGE_KEY = 'burn-entries';
const DELETED_HEALTH_STORAGE_KEY = 'deleted-health-burn-entries';

let webBurnEntries: BurnEntry[] = readWebStorageArray<BurnEntry>(STORAGE_KEY);
let deletedHealthBurnEntryIds = new Set(
  readWebStorageArray<{ id: string }>(DELETED_HEALTH_STORAGE_KEY).map((entry) => entry.id)
);

function entriesForDate(entries: BurnEntry[], date: string): BurnEntry[] {
  return entries
    .filter((entry) => entry.date === date)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function entriesForWeek(entries: BurnEntry[], startDate: string, endDate: string): BurnEntry[] {
  return entries
    .filter((entry) => entry.date >= startDate && entry.date <= endDate)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export function findWebBurnEntriesByDate(date: string): BurnEntry[] {
  return entriesForDate(webBurnEntries, date);
}

export function findWebBurnEntriesByDateRange(startDate: string, endDate: string): BurnEntry[] {
  return entriesForWeek(webBurnEntries, startDate, endDate);
}

export function findAllWebBurnEntries(): BurnEntry[] {
  return [...webBurnEntries].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
  );
}

export function addWebBurnEntry(entry: BurnEntry): void {
  webBurnEntries = [...webBurnEntries, entry];
  writeWebStorageArray(STORAGE_KEY, webBurnEntries);
}

export function updateWebBurnEntry(entry: BurnEntry): void {
  webBurnEntries = webBurnEntries.map((existing) => (existing.id === entry.id ? entry : existing));
  writeWebStorageArray(STORAGE_KEY, webBurnEntries);
}

export function removeWebBurnEntry(id: string): void {
  webBurnEntries = webBurnEntries.filter((entry) => entry.id !== id);
  writeWebStorageArray(STORAGE_KEY, webBurnEntries);
}

export function removeWebDailyHealthBurnEntriesByDateExcept(
  date: string,
  replacementId: string | null
): boolean {
  const previousCount = webBurnEntries.length;
  webBurnEntries = webBurnEntries.filter(
    (entry) =>
      entry.date !== date ||
      !entry.id.startsWith('health-') ||
      entry.sourceType?.startsWith('synced_') !== true ||
      entry.id === replacementId
  );
  writeWebStorageArray(STORAGE_KEY, webBurnEntries);
  return webBurnEntries.length !== previousCount;
}

export function markWebHealthBurnEntryDeleted(id: string): void {
  deletedHealthBurnEntryIds = new Set([...deletedHealthBurnEntryIds, id]);
  writeWebStorageArray(
    DELETED_HEALTH_STORAGE_KEY,
    [...deletedHealthBurnEntryIds].map((deletedId) => ({ id: deletedId }))
  );
}

export function clearWebDeletedHealthBurnEntry(id: string): void {
  deletedHealthBurnEntryIds.delete(id);
  writeWebStorageArray(
    DELETED_HEALTH_STORAGE_KEY,
    [...deletedHealthBurnEntryIds].map((deletedId) => ({ id: deletedId }))
  );
}

export function isWebHealthBurnEntryDeleted(id: string): boolean {
  return deletedHealthBurnEntryIds.has(id);
}

export function clearWebBurnEntriesForTests(): void {
  webBurnEntries = [];
  deletedHealthBurnEntryIds = new Set();
  clearWebStorageKeyForTests(STORAGE_KEY);
  clearWebStorageKeyForTests(DELETED_HEALTH_STORAGE_KEY);
}
