import type { DiaryEntry } from '@/types';

let webEntries: DiaryEntry[] = [];

function entriesForDate(entries: DiaryEntry[], date: string): DiaryEntry[] {
  return entries
    .filter((entry) => entry.date === date)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

function entriesForWeek(entries: DiaryEntry[], startDate: string, endDate: string): DiaryEntry[] {
  return entries
    .filter((entry) => entry.date >= startDate && entry.date <= endDate)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
}

export function findWebEntriesByDate(date: string): DiaryEntry[] {
  return entriesForDate(webEntries, date);
}

export function findWebEntriesByDateRange(startDate: string, endDate: string): DiaryEntry[] {
  return entriesForWeek(webEntries, startDate, endDate);
}

export function findAllWebEntries(): DiaryEntry[] {
  return entriesForWeek(webEntries, '0000-01-01', '9999-12-31');
}

export function addWebDiaryEntry(entry: DiaryEntry): void {
  webEntries = [...webEntries, entry];
}

export function removeWebDiaryEntry(id: string): void {
  webEntries = webEntries.filter((entry) => entry.id !== id);
}

export function updateWebDiaryEntryQuantity(id: string, quantityG: number): void {
  webEntries = webEntries.map((entry) => (entry.id === id ? { ...entry, quantityG } : entry));
}

export function clearWebDiaryEntriesForTests(): void {
  webEntries = [];
}
