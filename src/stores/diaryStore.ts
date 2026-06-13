import { create } from 'zustand';
import { Platform } from 'react-native';
import { DiaryRepository } from '@/db/repositories/DiaryRepository';
import { getDatabase } from '@/db/database';
import {
  addWebDiaryEntry,
  findAllWebEntries,
  findWebEntriesByDate,
  findWebEntriesByDateRange,
  clearWebDiaryEntries,
  removeWebDiaryEntry,
  updateWebDiaryEntry,
} from '@/stores/webDiaryEntries';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import type { DailyNutritionTotal, DiaryEntry } from '@/types';

interface DiaryState {
  entries: DiaryEntry[];
  selectedDate: string;
  weeklyEntries: DiaryEntry[];
  historyEntries: DiaryEntry[];
  historyNutritionTotals: DailyNutritionTotal[];
  historyLoaded: boolean;
  loadEntriesForDate: (date: string) => void;
  addEntry: (entry: DiaryEntry) => void;
  removeEntry: (id: string) => void;
  updateEntry: (entry: DiaryEntry) => void;
  clearAllEntries: () => void;
  loadWeeklyData: (endDate: string) => void;
  loadHistoryData: () => void;
}

function localDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function weekStartDate(endDate: string): string {
  const start = new Date(endDate + 'T00:00:00');
  start.setDate(start.getDate() - 6);
  return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
}

function isInWeek(date: string, endDate: string): boolean {
  return date >= weekStartDate(endDate) && date <= endDate;
}

function findAllEntries(): DiaryEntry[] {
  if (Platform.OS === 'web') {
    return findAllWebEntries();
  }
  return new DiaryRepository(getDatabase()).findAll();
}

function findAllNutritionTotals(): DailyNutritionTotal[] {
  const repo = new DiaryRepository(getDatabase());
  const bounds = repo.findDateBounds();
  if (!bounds) return [];
  return repo.findDailyNutritionByDateRange(bounds.startDate, bounds.endDate);
}

function findEntriesForWeek(endDate: string): DiaryEntry[] {
  const startDate = weekStartDate(endDate);
  if (Platform.OS === 'web') {
    return findWebEntriesByDateRange(startDate, endDate);
  }
  return new DiaryRepository(getDatabase()).findByDateRange(startDate, endDate);
}

function sortDiaryEntries(entries: DiaryEntry[]): DiaryEntry[] {
  return [...entries].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
  );
}

function refreshNutritionTotalsForDates(
  currentTotals: DailyNutritionTotal[],
  dates: string[]
): DailyNutritionTotal[] {
  if (Platform.OS === 'web' || dates.length === 0) return currentTotals;

  const uniqueDates = [...new Set(dates)];
  const repo = new DiaryRepository(getDatabase());
  const totalsByDate = new Map(currentTotals.map((total) => [total.date, total]));

  for (const date of uniqueDates) {
    const [updatedTotal] = repo.findDailyNutritionByDateRange(date, date);
    if (updatedTotal) {
      totalsByDate.set(date, updatedTotal);
    } else {
      totalsByDate.delete(date);
    }
  }

  return [...totalsByDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export const useDiaryStore = create<DiaryState>((set) => ({
  entries: [],
  selectedDate: localDateStr(),
  weeklyEntries: [],
  historyEntries: [],
  historyNutritionTotals: [],
  historyLoaded: false,
  loadEntriesForDate: (date) => {
    if (Platform.OS === 'web') {
      set({ entries: findWebEntriesByDate(date), selectedDate: date });
      return;
    }
    const repo = new DiaryRepository(getDatabase());
    set({ entries: repo.findByDate(date), selectedDate: date });
  },
  addEntry: (entry) => {
    if (Platform.OS !== 'web') {
      const repo = new DiaryRepository(getDatabase());
      repo.create(entry);
      refreshAndroidCalorieWidget();
    } else {
      addWebDiaryEntry(entry);
    }
    set((state) => ({
      entries:
        Platform.OS === 'web'
          ? findWebEntriesByDate(state.selectedDate)
          : entry.date === state.selectedDate
            ? [...state.entries, entry]
            : state.entries,
      weeklyEntries:
        Platform.OS === 'web'
          ? findEntriesForWeek(state.selectedDate)
          : isInWeek(entry.date, state.selectedDate)
            ? sortDiaryEntries([...state.weeklyEntries, entry])
            : state.weeklyEntries,
      historyEntries: Platform.OS === 'web' ? findAllEntries() : state.historyEntries,
      historyNutritionTotals:
        Platform.OS !== 'web' && state.historyLoaded
          ? refreshNutritionTotalsForDates(state.historyNutritionTotals, [entry.date])
          : state.historyNutritionTotals,
    }));
  },
  removeEntry: (id) => {
    if (Platform.OS !== 'web') {
      const repo = new DiaryRepository(getDatabase());
      repo.delete(id);
      refreshAndroidCalorieWidget();
    } else {
      removeWebDiaryEntry(id);
    }
    set((state) => ({
      entries:
        Platform.OS === 'web'
          ? findWebEntriesByDate(state.selectedDate)
          : state.entries.filter((e) => e.id !== id),
      weeklyEntries: findEntriesForWeek(state.selectedDate),
      historyEntries: Platform.OS === 'web' ? findAllEntries() : state.historyEntries,
      historyNutritionTotals:
        Platform.OS !== 'web' && state.historyLoaded
          ? findAllNutritionTotals()
          : state.historyNutritionTotals,
    }));
  },
  updateEntry: (entry) => {
    if (Platform.OS !== 'web') {
      const repo = new DiaryRepository(getDatabase());
      repo.update(entry);
      refreshAndroidCalorieWidget();
    } else {
      updateWebDiaryEntry(entry);
    }
    set((state) => ({
      entries:
        Platform.OS === 'web'
          ? findWebEntriesByDate(state.selectedDate)
          : state.entries.map((e) => (e.id === entry.id ? entry : e)),
      weeklyEntries: findEntriesForWeek(state.selectedDate),
      historyEntries: Platform.OS === 'web' ? findAllEntries() : state.historyEntries,
      historyNutritionTotals:
        Platform.OS !== 'web' && state.historyLoaded
          ? findAllNutritionTotals()
          : state.historyNutritionTotals,
    }));
  },
  clearAllEntries: () => {
    if (Platform.OS !== 'web') {
      new DiaryRepository(getDatabase()).deleteAll();
      refreshAndroidCalorieWidget();
    } else {
      clearWebDiaryEntries();
    }
    set({
      entries: [],
      weeklyEntries: [],
      historyEntries: [],
      historyNutritionTotals: [],
      historyLoaded: false,
    });
  },
  loadWeeklyData: (endDate) => {
    set({ weeklyEntries: findEntriesForWeek(endDate) });
  },
  loadHistoryData: () => {
    if (Platform.OS === 'web') {
      set({ historyEntries: findAllWebEntries(), historyLoaded: true });
      return;
    }
    set({
      historyNutritionTotals: findAllNutritionTotals(),
      historyEntries: [],
      historyLoaded: true,
    });
  },
}));
