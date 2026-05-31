import type { DiaryEntry } from '@/types';
import {
  clearWebStorageKeyForTests,
  readWebStorageArray,
  writeWebStorageArray,
} from '@/stores/webStorage';

const STORAGE_KEY = 'diary-entries';

let webEntries: DiaryEntry[] = readWebStorageArray<DiaryEntry>(STORAGE_KEY);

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
  writeWebStorageArray(STORAGE_KEY, webEntries);
}

export function removeWebDiaryEntry(id: string): void {
  webEntries = webEntries.filter((entry) => entry.id !== id);
  writeWebStorageArray(STORAGE_KEY, webEntries);
}

export function updateWebDiaryEntry(updatedEntry: DiaryEntry): void {
  webEntries = webEntries.map((entry) => (entry.id === updatedEntry.id ? updatedEntry : entry));
  writeWebStorageArray(STORAGE_KEY, webEntries);
}

export function clearWebDiaryEntries(): void {
  webEntries = [];
  clearWebStorageKeyForTests(STORAGE_KEY);
}

export const clearWebDiaryEntriesForTests = clearWebDiaryEntries;
