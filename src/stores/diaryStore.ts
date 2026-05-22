import { create } from 'zustand';
import { Platform } from 'react-native';
import { DiaryRepository } from '@/db/repositories/DiaryRepository';
import { getDatabase } from '@/db/database';
import {
  addWebDiaryEntry,
  findAllWebEntries,
  findWebEntriesByDate,
  findWebEntriesByDateRange,
  removeWebDiaryEntry,
  updateWebDiaryEntryQuantity,
} from '@/stores/webDiaryEntries';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import type { DiaryEntry } from '@/types';

interface DiaryState {
  entries: DiaryEntry[];
  selectedDate: string;
  weeklyEntries: DiaryEntry[];
  historyEntries: DiaryEntry[];
  loadEntriesForDate: (date: string) => void;
  addEntry: (entry: DiaryEntry) => void;
  removeEntry: (id: string) => void;
  updateEntry: (id: string, quantityG: number) => void;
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

export const useDiaryStore = create<DiaryState>((set) => ({
  entries: [],
  selectedDate: localDateStr(),
  weeklyEntries: [],
  historyEntries: [],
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
        Platform.OS === 'web' && isInWeek(entry.date, state.selectedDate)
          ? findWebEntriesByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
          : state.weeklyEntries,
      historyEntries: findAllEntries(),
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
      weeklyEntries:
        Platform.OS === 'web'
          ? findWebEntriesByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
          : state.weeklyEntries,
      historyEntries: findAllEntries(),
    }));
  },
  updateEntry: (id, quantityG) => {
    if (Platform.OS !== 'web') {
      const repo = new DiaryRepository(getDatabase());
      repo.updateQuantity(id, quantityG);
      refreshAndroidCalorieWidget();
    } else {
      updateWebDiaryEntryQuantity(id, quantityG);
    }
    set((state) => ({
      entries:
        Platform.OS === 'web'
          ? findWebEntriesByDate(state.selectedDate)
          : state.entries.map((e) => (e.id === id ? { ...e, quantityG } : e)),
      weeklyEntries:
        Platform.OS === 'web'
          ? findWebEntriesByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
          : state.weeklyEntries,
      historyEntries: findAllEntries(),
    }));
  },
  loadWeeklyData: (endDate) => {
    const startDate = weekStartDate(endDate);
    if (Platform.OS === 'web') {
      set({ weeklyEntries: findWebEntriesByDateRange(startDate, endDate) });
      return;
    }
    const repo = new DiaryRepository(getDatabase());
    set({ weeklyEntries: repo.findByDateRange(startDate, endDate) });
  },
  loadHistoryData: () => {
    if (Platform.OS === 'web') {
      set({ historyEntries: findAllWebEntries() });
      return;
    }
    const repo = new DiaryRepository(getDatabase());
    set({ historyEntries: repo.findAll() });
  },
}));
