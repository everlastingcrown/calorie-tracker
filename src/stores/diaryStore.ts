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
  refreshAfterExternalMutation: () => void;
  getEntriesByDateRange: (startDate: string, endDate: string) => DiaryEntry[];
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

function replaceEntry(entries: DiaryEntry[], entry: DiaryEntry): DiaryEntry[] {
  return entries.map((existing) => (existing.id === entry.id ? entry : existing));
}

function updateEntriesForEntry(entries: DiaryEntry[], entry: DiaryEntry, selectedDate: string) {
  const withoutEntry = entries.filter((existing) => existing.id !== entry.id);
  return isInWeek(entry.date, selectedDate)
    ? sortDiaryEntries([...withoutEntry, entry])
    : withoutEntry;
}

function findEntryById(entries: DiaryEntry[], id: string): DiaryEntry | undefined {
  return entries.find((entry) => entry.id === id);
}

function knownDatesForEntry(id: string, state: DiaryState): string[] {
  return [
    findEntryById(state.entries, id),
    findEntryById(state.weeklyEntries, id),
    findEntryById(state.historyEntries, id),
  ].flatMap((entry) => (entry ? [entry.date] : []));
}

function datesForUpdatedEntry(entry: DiaryEntry, state: DiaryState): string[] {
  return [entry.date, ...knownDatesForEntry(entry.id, state)];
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
    set((state) => {
      const datesToRefresh = knownDatesForEntry(id, state);
      return {
        entryCache: {},
        weeklyEntryCache: {},
        entries: diaryEntryStorage.storesHistoryEntriesInState
          ? diaryEntryStorage.findByDate(state.selectedDate)
          : state.entries.filter((e) => e.id !== id),
        weeklyEntries: diaryEntryStorage.storesHistoryEntriesInState
          ? findEntriesForWeek(state.selectedDate)
          : state.weeklyEntries.filter((entry) => entry.id !== id),
        historyEntries:
          diaryEntryStorage.storesHistoryEntriesInState && state.historyLoaded
            ? findAllEntries()
            : state.historyEntries,
        historyNutritionTotals:
          state.historyLoaded && !diaryEntryStorage.storesHistoryEntriesInState
            ? datesToRefresh.length > 0
              ? refreshNutritionTotalsForDates(state.historyNutritionTotals, datesToRefresh)
              : findAllNutritionTotals()
            : state.historyLoaded
              ? findAllNutritionTotals()
              : state.historyNutritionTotals,
      };
    });
  },
  updateEntry: (entry) => {
    diaryEntryStorage.update(entry);
    refreshAndroidCalorieWidget();
    set((state) => ({
      entryCache: {},
      weeklyEntryCache: {},
      entries: diaryEntryStorage.storesHistoryEntriesInState
        ? diaryEntryStorage.findByDate(state.selectedDate)
        : entry.date === state.selectedDate
          ? replaceEntry(state.entries, entry)
          : state.entries.filter((existing) => existing.id !== entry.id),
      weeklyEntries: diaryEntryStorage.storesHistoryEntriesInState
        ? findEntriesForWeek(state.selectedDate)
        : updateEntriesForEntry(state.weeklyEntries, entry, state.selectedDate),
      historyEntries:
        diaryEntryStorage.storesHistoryEntriesInState && state.historyLoaded
          ? findAllEntries()
          : replaceEntry(state.historyEntries, entry),
      historyNutritionTotals: state.historyLoaded
        ? refreshNutritionTotalsForDates(
            state.historyNutritionTotals,
            datesForUpdatedEntry(entry, state)
          )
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
  refreshAfterExternalMutation: () => {
    set((state) => ({
      entries: diaryEntryStorage.findByDate(state.selectedDate),
      weeklyEntries: findEntriesForWeek(state.selectedDate),
      historyEntries:
        diaryEntryStorage.storesHistoryEntriesInState && state.historyLoaded
          ? findAllEntries()
          : state.historyEntries,
      historyNutritionTotals: state.historyLoaded
        ? findAllNutritionTotals()
        : state.historyNutritionTotals,
      entryCache: {},
      weeklyEntryCache: {},
    }));
  },
  getEntriesByDateRange: (startDate, endDate) =>
    diaryEntryStorage.findByDateRange(startDate, endDate),
  getLastServingForFood: (foodId) => diaryEntryStorage.findLastServingForFood(foodId),
}));
