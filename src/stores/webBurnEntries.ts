import type { BurnEntry } from '@/types';

let webBurnEntries: BurnEntry[] = [];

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

export function addWebBurnEntry(entry: BurnEntry): void {
  webBurnEntries = [...webBurnEntries, entry];
}

export function removeWebBurnEntry(id: string): void {
  webBurnEntries = webBurnEntries.filter((entry) => entry.id !== id);
}

export function clearWebBurnEntriesForTests(): void {
  webBurnEntries = [];
}
