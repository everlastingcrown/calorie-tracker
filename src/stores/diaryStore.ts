import { create } from 'zustand';
import type { LastFoodServing } from '@/db/repositories/DiaryRepository';
import { createDiaryEntryStorage } from '@/stores/storageRepositories';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { isInWeek, localDateString, weekStartDate } from '@/utils/date';
import type { DailyNutritionTotal, DiaryEntry } from '@/types';

interface DiaryState {
  entries: DiaryEntry[];
  selectedDate: string;
  weeklyEntries: DiaryEntry[];
  historyEntries: DiaryEntry[];
  historyNutritionTotals: DailyNutritionTotal[];
  historyLoaded: boolean;
  entryCache: Record<string, DiaryEntry[]>;
  weeklyEntryCache: Record<string, DiaryEntry[]>;
  loadEntriesForDate: (date: string) => void;
  prefetchEntriesForDate: (date: string) => void;
  addEntry: (entry: DiaryEntry) => void;
  removeEntry: (id: string) => void;
  updateEntry: (entry: DiaryEntry) => void;
  clearAllEntries: () => void;
  loadWeeklyData: (endDate: string) => void;
  prefetchWeeklyData: (endDate: string) => void;
  loadHistoryData: () => void;
  getLastServingForFood: (foodId: string) => LastFoodServing | null;
}

const diaryEntryStorage = createDiaryEntryStorage();

function findAllEntries(): DiaryEntry[] {
  return diaryEntryStorage.findAll();
}

function findAllNutritionTotals(): DailyNutritionTotal[] {
  if (!diaryEntryStorage.providesNutritionTotals) return [];
  const bounds = diaryEntryStorage.findDateBounds();
  if (!bounds) return [];
  return diaryEntryStorage.findDailyNutritionByDateRange(bounds.startDate, bounds.endDate);
}

function findEntriesForWeek(endDate: string): DiaryEntry[] {
  const startDate = weekStartDate(endDate);
  return diaryEntryStorage.findByDateRange(startDate, endDate);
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
  if (!diaryEntryStorage.providesNutritionTotals || dates.length === 0) return currentTotals;

  const uniqueDates = [...new Set(dates)];
  const totalsByDate = new Map(currentTotals.map((total) => [total.date, total]));

  for (const date of uniqueDates) {
    const [updatedTotal] = diaryEntryStorage.findDailyNutritionByDateRange(date, date);
    if (updatedTotal) {
      totalsByDate.set(date, updatedTotal);
    } else {
      totalsByDate.delete(date);
    }
  }

  return [...totalsByDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export const useDiaryStore = create<DiaryState>((set, get) => ({
  entries: [],
  selectedDate: localDateString(),
  weeklyEntries: [],
  historyEntries: [],
  historyNutritionTotals: [],
  historyLoaded: false,
  entryCache: {},
  weeklyEntryCache: {},
  loadEntriesForDate: (date) => {
    const cachedEntries = get().entryCache[date];
    set({ entries: cachedEntries ?? diaryEntryStorage.findByDate(date), selectedDate: date });
  },
  prefetchEntriesForDate: (date) => {
    if (get().entryCache[date]) return;
    set((state) => ({
      entryCache: {
        ...state.entryCache,
        [date]: diaryEntryStorage.findByDate(date),
      },
    }));
  },
  addEntry: (entry) => {
    diaryEntryStorage.create(entry);
    refreshAndroidCalorieWidget();
    set((state) => ({
      entryCache: {},
      weeklyEntryCache: {},
      entries: diaryEntryStorage.storesHistoryEntriesInState
        ? diaryEntryStorage.findByDate(state.selectedDate)
        : entry.date === state.selectedDate
          ? [...state.entries, entry]
          : state.entries,
      weeklyEntries: diaryEntryStorage.storesHistoryEntriesInState
        ? findEntriesForWeek(state.selectedDate)
        : isInWeek(entry.date, state.selectedDate)
          ? sortDiaryEntries([...state.weeklyEntries, entry])
          : state.weeklyEntries,
      historyEntries:
        diaryEntryStorage.storesHistoryEntriesInState && state.historyLoaded
          ? findAllEntries()
          : state.historyEntries,
      historyNutritionTotals: state.historyLoaded
        ? refreshNutritionTotalsForDates(state.historyNutritionTotals, [entry.date])
        : state.historyNutritionTotals,
    }));
  },
  removeEntry: (id) => {
    diaryEntryStorage.delete(id);
    refreshAndroidCalorieWidget();
    set((state) => ({
      entryCache: {},
      weeklyEntryCache: {},
      entries: diaryEntryStorage.storesHistoryEntriesInState
        ? diaryEntryStorage.findByDate(state.selectedDate)
        : state.entries.filter((e) => e.id !== id),
      weeklyEntries: findEntriesForWeek(state.selectedDate),
      historyEntries:
        diaryEntryStorage.storesHistoryEntriesInState && state.historyLoaded
          ? findAllEntries()
          : state.historyEntries,
      historyNutritionTotals: state.historyLoaded
        ? findAllNutritionTotals()
        : state.historyNutritionTotals,
    }));
  },
  updateEntry: (entry) => {
    diaryEntryStorage.update(entry);
    refreshAndroidCalorieWidget();
    set((state) => ({
      entryCache: {},
      weeklyEntryCache: {},
      entries: diaryEntryStorage.storesHistoryEntriesInState
        ? diaryEntryStorage.findByDate(state.selectedDate)
        : state.entries.map((e) => (e.id === entry.id ? entry : e)),
      weeklyEntries: findEntriesForWeek(state.selectedDate),
      historyEntries:
        diaryEntryStorage.storesHistoryEntriesInState && state.historyLoaded
          ? findAllEntries()
          : state.historyEntries,
      historyNutritionTotals: state.historyLoaded
        ? findAllNutritionTotals()
        : state.historyNutritionTotals,
    }));
  },
  clearAllEntries: () => {
    diaryEntryStorage.deleteAll();
    refreshAndroidCalorieWidget();
    set({
      entries: [],
      weeklyEntries: [],
      historyEntries: [],
      historyNutritionTotals: [],
      historyLoaded: false,
      entryCache: {},
      weeklyEntryCache: {},
    });
  },
  loadWeeklyData: (endDate) => {
    const cachedEntries = get().weeklyEntryCache[endDate];
    set({ weeklyEntries: cachedEntries ?? findEntriesForWeek(endDate) });
  },
  prefetchWeeklyData: (endDate) => {
    if (get().weeklyEntryCache[endDate]) return;
    set((state) => ({
      weeklyEntryCache: {
        ...state.weeklyEntryCache,
        [endDate]: findEntriesForWeek(endDate),
      },
    }));
  },
  loadHistoryData: () => {
    set({
      historyNutritionTotals: findAllNutritionTotals(),
      historyEntries: diaryEntryStorage.storesHistoryEntriesInState ? findAllEntries() : [],
      historyLoaded: true,
    });
  },
  getLastServingForFood: (foodId) => diaryEntryStorage.findLastServingForFood(foodId),
}));
