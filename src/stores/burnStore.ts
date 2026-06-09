import { create } from 'zustand';
import { Platform } from 'react-native';
import { BurnRepository } from '@/db/repositories/BurnRepository';
import { getDatabase } from '@/db/database';
import {
  addWebBurnEntry,
  clearWebDeletedHealthBurnEntry,
  findAllWebBurnEntries,
  findWebBurnEntriesByDate,
  findWebBurnEntriesByDateRange,
  isWebHealthBurnEntryDeleted,
  markWebHealthBurnEntryDeleted,
  removeWebBurnEntry,
  updateWebBurnEntry,
} from '@/stores/webBurnEntries';
import type { BurnEntry, DailyBurnTotal, HealthReading } from '@/types';

interface ImportHealthReadingsOptions {
  force?: boolean;
}

interface BurnState {
  entries: BurnEntry[];
  selectedDate: string;
  weeklyEntries: BurnEntry[];
  historyEntries: BurnEntry[];
  historyCalorieTotals: DailyBurnTotal[];
  loadEntriesForDate: (date: string) => void;
  addEntry: (entry: BurnEntry) => void;
  updateEntry: (entry: BurnEntry) => void;
  importHealthReadings: (
    date: string,
    readings: HealthReading[],
    options?: ImportHealthReadingsOptions
  ) => BurnEntry | null;
  removeEntry: (id: string) => void;
  loadWeeklyData: (endDate: string) => void;
  loadHistoryData: () => void;
}

const deletedHealthBurnEntryIds = new Set<string>();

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

function healthBurnId(source: string, date: string): string {
  return `health-${source.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${date}`;
}

function isAutomaticHealthBurnEntryId(id: string): boolean {
  return id.startsWith('health-') || id.startsWith('garmin-activity-');
}

function isDeletedHealthBurnEntry(id: string): boolean {
  if (deletedHealthBurnEntryIds.has(id)) return true;
  if (Platform.OS === 'web') return isWebHealthBurnEntryDeleted(id);
  const repo = new BurnRepository(getDatabase());
  return repo.isHealthEntryDeleted(id);
}

function markHealthBurnEntryDeleted(id: string): void {
  if (!isAutomaticHealthBurnEntryId(id)) return;
  deletedHealthBurnEntryIds.add(id);
  if (Platform.OS !== 'web') {
    const repo = new BurnRepository(getDatabase());
    repo.markHealthEntryDeleted(id, new Date().toISOString());
  } else {
    markWebHealthBurnEntryDeleted(id);
  }
}

function clearDeletedHealthBurnEntry(id: string): void {
  if (!isAutomaticHealthBurnEntryId(id)) return;
  deletedHealthBurnEntryIds.delete(id);
  if (Platform.OS !== 'web') {
    const repo = new BurnRepository(getDatabase());
    repo.clearDeletedHealthEntry(id);
  } else {
    clearWebDeletedHealthBurnEntry(id);
  }
}

function buildHealthBurnEntry(date: string, readings: HealthReading[]): BurnEntry | null {
  const calorieReadings = readings.filter(
    (reading) =>
      reading.date === date &&
      (reading.type === 'active_calories' || reading.type === 'total_calories') &&
      reading.value > 0
  );
  const readingsToImport = calorieReadings.some((reading) => reading.type === 'total_calories')
    ? calorieReadings.filter((reading) => reading.type === 'total_calories')
    : calorieReadings;
  const caloriesBurned = Math.round(
    readingsToImport.reduce((sum, reading) => sum + reading.value, 0)
  );
  if (caloriesBurned <= 0) return null;
  const source = readingsToImport[0]?.source ?? 'Health';
  const hasTotalCalories = readingsToImport.some((reading) => reading.type === 'total_calories');
  const sortedSyncTimes = readingsToImport
    .map((reading) => reading.sourceSyncedAt ?? reading.endAt)
    .filter((syncedAt): syncedAt is string => Boolean(syncedAt))
    .sort();
  const syncedAt = sortedSyncTimes[sortedSyncTimes.length - 1] ?? new Date().toISOString();
  return {
    id: healthBurnId(source, date),
    name: hasTotalCalories ? `${source} TDEE offset` : `${source} calories`,
    date,
    durationMinutes: 0,
    caloriesBurned,
    createdAt: syncedAt,
    sourceType: hasTotalCalories ? 'synced_total_calories' : 'synced_active_calories',
    syncedAt,
    sourceName: source,
  };
}

function findAllCalorieTotals(): DailyBurnTotal[] {
  const repo = new BurnRepository(getDatabase());
  const bounds = repo.findDateBounds();
  if (!bounds) return [];
  return repo.findDailyCaloriesByDateRange(bounds.startDate, bounds.endDate);
}

export const useBurnStore = create<BurnState>((set) => ({
  entries: [],
  selectedDate: localDateStr(),
  weeklyEntries: [],
  historyEntries: [],
  historyCalorieTotals: [],
  loadEntriesForDate: (date) => {
    if (Platform.OS === 'web') {
      set({ entries: findWebBurnEntriesByDate(date), selectedDate: date });
      return;
    }
    const repo = new BurnRepository(getDatabase());
    set({ entries: repo.findByDate(date) ?? [], selectedDate: date });
  },
  addEntry: (entry) => {
    clearDeletedHealthBurnEntry(entry.id);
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
      historyEntries:
        Platform.OS === 'web' ? findAllWebBurnEntries() : [...(state.historyEntries ?? []), entry],
      historyCalorieTotals:
        Platform.OS === 'web' ? state.historyCalorieTotals : findAllCalorieTotals(),
    }));
  },
  updateEntry: (entry) => {
    if (Platform.OS !== 'web') {
      const repo = new BurnRepository(getDatabase());
      repo.update(entry);
    } else {
      updateWebBurnEntry(entry);
    }
    set((state) => ({
      entries:
        Platform.OS === 'web'
          ? findWebBurnEntriesByDate(state.selectedDate)
          : (state.entries ?? []).map((existing) => (existing.id === entry.id ? entry : existing)),
      weeklyEntries:
        Platform.OS === 'web'
          ? findWebBurnEntriesByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
          : (state.weeklyEntries ?? []).map((existing) =>
              existing.id === entry.id ? entry : existing
            ),
      historyEntries:
        Platform.OS === 'web'
          ? findAllWebBurnEntries()
          : (state.historyEntries ?? []).map((existing) =>
              existing.id === entry.id ? entry : existing
            ),
      historyCalorieTotals:
        Platform.OS === 'web' ? state.historyCalorieTotals : findAllCalorieTotals(),
    }));
  },
  importHealthReadings: (date, readings, options = {}) => {
    const entry = buildHealthBurnEntry(date, readings);
    if (!entry) return null;
    if (options.force) {
      clearDeletedHealthBurnEntry(entry.id);
    } else if (isDeletedHealthBurnEntry(entry.id)) {
      return null;
    }
    if (Platform.OS !== 'web') {
      const repo = new BurnRepository(getDatabase());
      repo.delete(entry.id);
      repo.create(entry);
    } else {
      removeWebBurnEntry(entry.id);
      addWebBurnEntry(entry);
    }
    set((state) => ({
      entries:
        Platform.OS === 'web'
          ? findWebBurnEntriesByDate(state.selectedDate)
          : entry.date === state.selectedDate
            ? [...(state.entries ?? []).filter((existing) => existing.id !== entry.id), entry]
            : (state.entries ?? []),
      weeklyEntries:
        isInWeek(entry.date, state.selectedDate) ||
        state.weeklyEntries.some((e) => e.id === entry.id)
          ? Platform.OS === 'web'
            ? findWebBurnEntriesByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
            : [
                ...(state.weeklyEntries ?? []).filter((existing) => existing.id !== entry.id),
                entry,
              ].sort(
                (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
              )
          : (state.weeklyEntries ?? []),
      historyEntries:
        Platform.OS === 'web'
          ? findAllWebBurnEntries()
          : [
              ...(state.historyEntries ?? []).filter((existing) => existing.id !== entry.id),
              entry,
            ].sort(
              (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
            ),
      historyCalorieTotals:
        Platform.OS === 'web' ? state.historyCalorieTotals : findAllCalorieTotals(),
    }));
    return entry;
  },
  removeEntry: (id) => {
    markHealthBurnEntryDeleted(id);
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
      historyEntries:
        Platform.OS === 'web'
          ? findAllWebBurnEntries()
          : (state.historyEntries ?? []).filter((entry) => entry.id !== id),
      historyCalorieTotals:
        Platform.OS === 'web' ? state.historyCalorieTotals : findAllCalorieTotals(),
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
  loadHistoryData: () => {
    if (Platform.OS === 'web') {
      set({ historyEntries: findAllWebBurnEntries() });
      return;
    }
    set({ historyCalorieTotals: findAllCalorieTotals(), historyEntries: [] });
  },
}));
