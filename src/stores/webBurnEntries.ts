import type { BurnEntry } from '@/types';
import {
  clearWebStorageKeyForTests,
  readWebStorageArray,
  writeWebStorageArray,
} from '@/stores/webStorage';

const STORAGE_KEY = 'burn-entries';

let webBurnEntries: BurnEntry[] = readWebStorageArray<BurnEntry>(STORAGE_KEY);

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

export function clearWebBurnEntriesForTests(): void {
  webBurnEntries = [];
  clearWebStorageKeyForTests(STORAGE_KEY);
}
