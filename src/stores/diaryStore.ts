import { create } from 'zustand';
import { Platform } from 'react-native';
import { DiaryRepository } from '@/db/repositories/DiaryRepository';
import { getDatabase } from '@/db/database';
import type { DiaryEntry } from '@/types';

interface DiaryState {
  entries: DiaryEntry[];
  selectedDate: string;
  loadEntriesForDate: (date: string) => void;
  addEntry: (entry: DiaryEntry) => void;
  removeEntry: (id: string) => void;
  updateEntry: (id: string, quantityG: number) => void;
}

export const useDiaryStore = create<DiaryState>((set, get) => ({
  entries: [],
  selectedDate: new Date().toISOString().split('T')[0],
  loadEntriesForDate: (date) => {
    if (Platform.OS === 'web') {
      set({ selectedDate: date });
      return;
    }
    const repo = new DiaryRepository(getDatabase());
    set({ entries: repo.findByDate(date), selectedDate: date });
  },
  addEntry: (entry) => {
    if (Platform.OS !== 'web') {
      const repo = new DiaryRepository(getDatabase());
      repo.create(entry);
    }
    if (entry.date === get().selectedDate) {
      set((state) => ({ entries: [...state.entries, entry] }));
    }
  },
  removeEntry: (id) => {
    if (Platform.OS !== 'web') {
      const repo = new DiaryRepository(getDatabase());
      repo.delete(id);
    }
    set((state) => ({ entries: state.entries.filter((e) => e.id !== id) }));
  },
  updateEntry: (id, quantityG) => {
    if (Platform.OS !== 'web') {
      const repo = new DiaryRepository(getDatabase());
      repo.updateQuantity(id, quantityG);
    }
    set((state) => ({
      entries: state.entries.map((e) => (e.id === id ? { ...e, quantityG } : e)),
    }));
  },
}));
