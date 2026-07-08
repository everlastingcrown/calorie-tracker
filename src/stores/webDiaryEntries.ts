import type { DiaryEntry } from '@/types';
import { findAllWebFoodsIncludingQuickAdd, removeWebFood } from '@/stores/webFoods';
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

export function findLastWebServingForFood(foodId: string): {
  quantityG: number;
  servingQuantity: number | null;
  servingUnit: DiaryEntry['servingUnit'];
  mealType: DiaryEntry['mealType'];
} | null {
  const [entry] = webEntries
    .filter((currentEntry) => currentEntry.foodId === foodId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  if (!entry) return null;
  return {
    quantityG: entry.quantityG,
    servingQuantity: entry.servingQuantity ?? null,
    servingUnit: entry.servingUnit ?? null,
    mealType: entry.mealType,
  };
}

export function addWebDiaryEntry(entry: DiaryEntry): void {
  webEntries = [...webEntries, entry];
  writeWebStorageArray(STORAGE_KEY, webEntries);
}

export function removeWebDiaryEntry(id: string): void {
  const entry = webEntries.find((currentEntry) => currentEntry.id === id);
  webEntries = webEntries.filter((entry) => entry.id !== id);
  writeWebStorageArray(STORAGE_KEY, webEntries);

  if (!entry || webEntries.some((currentEntry) => currentEntry.foodId === entry.foodId)) return;

  const food = findAllWebFoodsIncludingQuickAdd().find(
    (currentFood) => currentFood.id === entry.foodId
  );
  if (food?.source === 'quick_add') {
    removeWebFood(food.id);
  }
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
