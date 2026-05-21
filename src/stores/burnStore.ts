import { create } from 'zustand';
import { Platform } from 'react-native';
import { BurnRepository } from '@/db/repositories/BurnRepository';
import { getDatabase } from '@/db/database';
import {
  addWebBurnEntry,
  findWebBurnEntriesByDate,
  findWebBurnEntriesByDateRange,
  removeWebBurnEntry,
} from '@/stores/webBurnEntries';
import type { BurnEntry } from '@/types';

interface BurnState {
  entries: BurnEntry[];
  selectedDate: string;
  weeklyEntries: BurnEntry[];
  loadEntriesForDate: (date: string) => void;
  addEntry: (entry: BurnEntry) => void;
  removeEntry: (id: string) => void;
  loadWeeklyData: (endDate: string) => void;
}

function weekStartDate(endDate: string): string {
  const start = new Date(endDate + 'T00:00:00');
  start.setDate(start.getDate() - 6);
  return `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
}

function localDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isInWeek(date: string, endDate: string): boolean {
  return date >= weekStartDate(endDate) && date <= endDate;
}

export const useBurnStore = create<BurnState>((set) => ({
  entries: [],
  selectedDate: localDateStr(),
  weeklyEntries: [],
  loadEntriesForDate: (date) => {
    if (Platform.OS === 'web') {
      set({ entries: findWebBurnEntriesByDate(date), selectedDate: date });
      return;
    }
    const repo = new BurnRepository(getDatabase());
    set({ entries: repo.findByDate(date) ?? [], selectedDate: date });
  },
  addEntry: (entry) => {
    if (Platform.OS !== 'web') {
      const repo = new BurnRepository(getDatabase());
      repo.create(entry);
    } else {
      addWebBurnEntry(entry);
    }
    set((state) => ({
      entries:
        Platform.OS === 'web'
          ? findWebBurnEntriesByDate(state.selectedDate)
          : entry.date === state.selectedDate
            ? [...(state.entries ?? []), entry]
            : (state.entries ?? []),
      weeklyEntries:
        Platform.OS === 'web' && isInWeek(entry.date, state.selectedDate)
          ? findWebBurnEntriesByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
          : (state.weeklyEntries ?? []),
    }));
  },
  removeEntry: (id) => {
    if (Platform.OS !== 'web') {
      const repo = new BurnRepository(getDatabase());
      repo.delete(id);
    } else {
      removeWebBurnEntry(id);
    }
    set((state) => ({
      entries:
        Platform.OS === 'web'
          ? findWebBurnEntriesByDate(state.selectedDate)
          : (state.entries ?? []).filter((entry) => entry.id !== id),
      weeklyEntries:
        Platform.OS === 'web'
          ? findWebBurnEntriesByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
          : (state.weeklyEntries ?? []),
    }));
  },
  loadWeeklyData: (endDate) => {
    const startDate = weekStartDate(endDate);
    if (Platform.OS === 'web') {
      set({ weeklyEntries: findWebBurnEntriesByDateRange(startDate, endDate) });
      return;
    }
    const repo = new BurnRepository(getDatabase());
    set({ weeklyEntries: repo.findByDateRange(startDate, endDate) ?? [] });
  },
}));
