import { create } from 'zustand';
import { createBurnEntryStorage } from '@/stores/storageRepositories';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { isInWeek, localDateString, weekStartDate } from '@/utils/date';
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
  entryCache: Record<string, BurnEntry[]>;
  weeklyEntryCache: Record<string, BurnEntry[]>;
  getEntriesByDateRange: (startDate: string, endDate: string) => BurnEntry[];
  loadEntriesForDate: (date: string) => void;
  prefetchEntriesForDate: (date: string) => void;
  addEntry: (entry: BurnEntry) => void;
  updateEntry: (entry: BurnEntry) => void;
  importHealthReadings: (
    date: string,
    readings: HealthReading[],
    options?: ImportHealthReadingsOptions
  ) => BurnEntry | null;
  importHealthBurnEntries: (
    entries: BurnEntry[],
    options?: ImportHealthReadingsOptions
  ) => BurnEntry[];
  removeEntry: (id: string) => void;
  loadWeeklyData: (endDate: string) => void;
  prefetchWeeklyData: (endDate: string) => void;
  loadHistoryData: () => void;
  refreshAfterExternalMutation: () => void;
}

const deletedHealthBurnEntryIds = new Set<string>();
const burnEntryStorage = createBurnEntryStorage();

function healthBurnId(source: string, date: string): string {
  return `health-${source.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${date}`;
}

function validIsoDateTime(value: string | null | undefined): string | null {
  if (!value || Number.isNaN(new Date(value).getTime())) return null;
  return value;
}

function isAutomaticHealthBurnEntryId(id: string): boolean {
  return id.startsWith('health-') || id.startsWith('garmin-activity-');
}

function isDailyHealthBurnEntry(entry: BurnEntry): boolean {
  return entry.id.startsWith('health-') && entry.sourceType?.startsWith('synced_') === true;
}

function withoutReplacedHealthEntries(
  entries: BurnEntry[],
  date: string,
  replacementId: string | null
): BurnEntry[] {
  return entries.filter(
    (entry) => entry.date !== date || !isDailyHealthBurnEntry(entry) || entry.id === replacementId
  );
}

function healthRecordDurationMinutes(readings: HealthReading[]): number {
  const times = readings
    .flatMap((reading) => reading.syncDetails ?? [])
    .filter((detail) => detail.usedInImport !== false)
    .flatMap((detail) => [detail.startTime, detail.endTime])
    .filter((value): value is string => Boolean(value))
    .map((value) => new Date(value).getTime())
    .filter(Number.isFinite);
  if (times.length < 2) return 0;

  return Math.max(0, Math.round((Math.max(...times) - Math.min(...times)) / 60_000));
}

function isDeletedHealthBurnEntry(id: string): boolean {
  if (deletedHealthBurnEntryIds.has(id)) return true;
  return burnEntryStorage.isHealthEntryDeleted(id);
}

function markHealthBurnEntryDeleted(id: string): void {
  if (!isAutomaticHealthBurnEntryId(id)) return;
  deletedHealthBurnEntryIds.add(id);
  burnEntryStorage.markHealthEntryDeleted(id, new Date().toISOString());
}

function clearDeletedHealthBurnEntry(id: string): void {
  if (!isAutomaticHealthBurnEntryId(id)) return;
  deletedHealthBurnEntryIds.delete(id);
  burnEntryStorage.clearDeletedHealthEntry(id);
}

function buildHealthBurnEntry(date: string, readings: HealthReading[]): BurnEntry | null {
  const calorieReadings = readings.filter(
    (reading) =>
      reading.date === date &&
      (reading.type === 'active_calories' || reading.type === 'total_calories') &&
      Number.isFinite(reading.value) &&
      reading.value !== 0
  );
  const readingsToImport = calorieReadings.some((reading) => reading.type === 'total_calories')
    ? calorieReadings.filter((reading) => reading.type === 'total_calories')
    : calorieReadings;
  const caloriesBurned = Math.round(
    readingsToImport.reduce((sum, reading) => sum + reading.value, 0)
  );
  if (caloriesBurned === 0) return null;
  const hasTotalCalories = readingsToImport.some((reading) => reading.type === 'total_calories');
  const source = readingsToImport[0]?.source ?? 'Health';
  const sortedSyncTimes = readingsToImport
    .map((reading) => validIsoDateTime(reading.sourceSyncedAt) ?? validIsoDateTime(reading.endAt))
    .filter((syncedAt): syncedAt is string => syncedAt !== null)
    .sort();
  const syncedAt = sortedSyncTimes[sortedSyncTimes.length - 1] ?? new Date().toISOString();
  const syncDetails = readingsToImport.flatMap((reading) => reading.syncDetails ?? []);
  const providerName = source.includes('Apple Health') ? 'Apple Health' : 'Health Connect';
  return {
    id: healthBurnId(source, date),
    name: hasTotalCalories ? `${providerName} TDEE offset` : `${providerName} active calories`,
    date,
    durationMinutes: healthRecordDurationMinutes(readingsToImport),
    caloriesBurned,
    createdAt: syncedAt,
    sourceType: hasTotalCalories ? 'synced_total_calories' : 'synced_active_calories',
    syncedAt,
    sourceName: source,
    ...(syncDetails.length ? { syncDetails } : {}),
  };
}

function findAllCalorieTotals(): DailyBurnTotal[] {
  if (!burnEntryStorage.providesCalorieTotals) return [];
  const bounds = burnEntryStorage.findDateBounds();
  if (!bounds) return [];
  return burnEntryStorage.findDailyCaloriesByDateRange(
    bounds.startDate,
    bounds.endDate,
    localDateString()
  );
}

function mergeBurnEntries(existing: BurnEntry[], imported: BurnEntry[]): BurnEntry[] {
  const importedIds = new Set(imported.map((entry) => entry.id));
  return [...existing.filter((entry) => !importedIds.has(entry.id)), ...imported].sort(
    (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
  );
}

export const useBurnStore = create<BurnState>((set, get) => ({
  getEntriesByDateRange: (startDate, endDate) =>
    burnEntryStorage.findByDateRange(startDate, endDate) ?? [],
  entries: [],
  selectedDate: localDateString(),
  weeklyEntries: [],
  historyEntries: [],
  historyCalorieTotals: [],
  entryCache: {},
  weeklyEntryCache: {},
  loadEntriesForDate: (date) => {
    const cachedEntries = get().entryCache[date];
    set({ entries: cachedEntries ?? burnEntryStorage.findByDate(date) ?? [], selectedDate: date });
  },
  prefetchEntriesForDate: (date) => {
    if (get().entryCache[date]) return;
    set((state) => ({
      entryCache: {
        ...state.entryCache,
        [date]: burnEntryStorage.findByDate(date) ?? [],
      },
    }));
  },
  addEntry: (entry) => {
    clearDeletedHealthBurnEntry(entry.id);
    burnEntryStorage.create(entry);
    refreshAndroidCalorieWidget();
    set((state) => ({
      entryCache: {},
      weeklyEntryCache: {},
      entries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findByDate(state.selectedDate)
        : entry.date === state.selectedDate
          ? [...(state.entries ?? []), entry]
          : (state.entries ?? []),
      weeklyEntries:
        burnEntryStorage.storesHistoryEntriesInState && isInWeek(entry.date, state.selectedDate)
          ? burnEntryStorage.findByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
          : (state.weeklyEntries ?? []),
      historyEntries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findAll()
        : [...(state.historyEntries ?? []), entry],
      historyCalorieTotals: burnEntryStorage.providesCalorieTotals
        ? findAllCalorieTotals()
        : state.historyCalorieTotals,
    }));
  },
  updateEntry: (entry) => {
    burnEntryStorage.update(entry);
    refreshAndroidCalorieWidget();
    set((state) => ({
      entryCache: {},
      weeklyEntryCache: {},
      entries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findByDate(state.selectedDate)
        : (state.entries ?? []).map((existing) => (existing.id === entry.id ? entry : existing)),
      weeklyEntries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
        : (state.weeklyEntries ?? []).map((existing) =>
            existing.id === entry.id ? entry : existing
          ),
      historyEntries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findAll()
        : (state.historyEntries ?? []).map((existing) =>
            existing.id === entry.id ? entry : existing
          ),
      historyCalorieTotals: burnEntryStorage.providesCalorieTotals
        ? findAllCalorieTotals()
        : state.historyCalorieTotals,
    }));
  },
  importHealthReadings: (date, readings, options = {}) => {
    const entry = buildHealthBurnEntry(date, readings);
    // A daily health import is a snapshot from the currently selected source.
    // Remove another source's snapshot without tombstoning it so switching back
    // can restore it on the next sync. Manual entries and activity-level imports
    // are deliberately left alone.
    const replacementId = entry?.id ?? null;
    const replacedExistingEntry = burnEntryStorage.deleteDailyHealthEntriesByDateExcept(
      date,
      replacementId
    );
    const refreshAfterRemoval = () => {
      if (!replacedExistingEntry) return;
      refreshAndroidCalorieWidget();
      set((state) => ({
        entryCache: {},
        weeklyEntryCache: {},
        entries: burnEntryStorage.storesHistoryEntriesInState
          ? burnEntryStorage.findByDate(state.selectedDate)
          : withoutReplacedHealthEntries(state.entries ?? [], date, replacementId),
        weeklyEntries: burnEntryStorage.storesHistoryEntriesInState
          ? burnEntryStorage.findByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
          : withoutReplacedHealthEntries(state.weeklyEntries ?? [], date, replacementId),
        historyEntries: burnEntryStorage.storesHistoryEntriesInState
          ? burnEntryStorage.findAll()
          : withoutReplacedHealthEntries(state.historyEntries ?? [], date, replacementId),
        historyCalorieTotals: burnEntryStorage.providesCalorieTotals
          ? findAllCalorieTotals()
          : state.historyCalorieTotals,
      }));
    };
    if (!entry) {
      refreshAfterRemoval();
      return null;
    }
    if (options.force) {
      clearDeletedHealthBurnEntry(entry.id);
    } else if (isDeletedHealthBurnEntry(entry.id)) {
      refreshAfterRemoval();
      return null;
    }
    burnEntryStorage.delete(entry.id);
    burnEntryStorage.create(entry);
    refreshAndroidCalorieWidget();
    set((state) => ({
      entryCache: {},
      weeklyEntryCache: {},
      entries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findByDate(state.selectedDate)
        : entry.date === state.selectedDate
          ? [
              ...withoutReplacedHealthEntries(state.entries ?? [], date, replacementId).filter(
                (existing) => existing.id !== entry.id
              ),
              entry,
            ]
          : withoutReplacedHealthEntries(state.entries ?? [], date, replacementId),
      weeklyEntries:
        isInWeek(entry.date, state.selectedDate) ||
        state.weeklyEntries.some((e) => e.id === entry.id)
          ? burnEntryStorage.storesHistoryEntriesInState
            ? burnEntryStorage.findByDateRange(
                weekStartDate(state.selectedDate),
                state.selectedDate
              )
            : [
                ...withoutReplacedHealthEntries(
                  state.weeklyEntries ?? [],
                  date,
                  replacementId
                ).filter((existing) => existing.id !== entry.id),
                entry,
              ].sort(
                (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
              )
          : withoutReplacedHealthEntries(state.weeklyEntries ?? [], date, replacementId),
      historyEntries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findAll()
        : [
            ...withoutReplacedHealthEntries(state.historyEntries ?? [], date, replacementId).filter(
              (existing) => existing.id !== entry.id
            ),
            entry,
          ].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)),
      historyCalorieTotals: burnEntryStorage.providesCalorieTotals
        ? findAllCalorieTotals()
        : state.historyCalorieTotals,
    }));
    return entry;
  },
  importHealthBurnEntries: (entries, options = {}) => {
    const imported = entries.filter((entry) => {
      if (!isAutomaticHealthBurnEntryId(entry.id)) return false;
      if (options.force) {
        clearDeletedHealthBurnEntry(entry.id);
        return true;
      }
      return !isDeletedHealthBurnEntry(entry.id);
    });
    if (!imported.length) return [];

    for (const entry of imported) {
      burnEntryStorage.delete(entry.id);
      burnEntryStorage.create(entry);
    }
    refreshAndroidCalorieWidget();
    set((state) => ({
      entryCache: {},
      weeklyEntryCache: {},
      entries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findByDate(state.selectedDate)
        : mergeBurnEntries(
            state.entries ?? [],
            imported.filter((entry) => entry.date === state.selectedDate)
          ),
      weeklyEntries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
        : mergeBurnEntries(
            state.weeklyEntries ?? [],
            imported.filter((entry) => isInWeek(entry.date, state.selectedDate))
          ),
      historyEntries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findAll()
        : mergeBurnEntries(state.historyEntries ?? [], imported),
      historyCalorieTotals: burnEntryStorage.providesCalorieTotals
        ? findAllCalorieTotals()
        : state.historyCalorieTotals,
    }));
    return imported;
  },
  removeEntry: (id) => {
    markHealthBurnEntryDeleted(id);
    burnEntryStorage.delete(id);
    refreshAndroidCalorieWidget();
    set((state) => ({
      entryCache: {},
      weeklyEntryCache: {},
      entries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findByDate(state.selectedDate)
        : (state.entries ?? []).filter((entry) => entry.id !== id),
      weeklyEntries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findByDateRange(weekStartDate(state.selectedDate), state.selectedDate)
        : (state.weeklyEntries ?? []),
      historyEntries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findAll()
        : (state.historyEntries ?? []).filter((entry) => entry.id !== id),
      historyCalorieTotals: burnEntryStorage.providesCalorieTotals
        ? findAllCalorieTotals()
        : state.historyCalorieTotals,
    }));
  },
  loadWeeklyData: (endDate) => {
    const cachedEntries = get().weeklyEntryCache[endDate];
    if (cachedEntries) {
      set({ weeklyEntries: cachedEntries });
      return;
    }
    const startDate = weekStartDate(endDate);
    set({ weeklyEntries: burnEntryStorage.findByDateRange(startDate, endDate) ?? [] });
  },
  prefetchWeeklyData: (endDate) => {
    if (get().weeklyEntryCache[endDate]) return;
    const startDate = weekStartDate(endDate);
    set((state) => ({
      weeklyEntryCache: {
        ...state.weeklyEntryCache,
        [endDate]: burnEntryStorage.findByDateRange(startDate, endDate) ?? [],
      },
    }));
  },
  loadHistoryData: () => {
    set({
      historyCalorieTotals: findAllCalorieTotals(),
      historyEntries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findAll()
        : [],
    });
  },
  refreshAfterExternalMutation: () => {
    set((state) => ({
      entries: burnEntryStorage.findByDate(state.selectedDate) ?? [],
      weeklyEntries:
        burnEntryStorage.findByDateRange(weekStartDate(state.selectedDate), state.selectedDate) ??
        [],
      historyEntries: burnEntryStorage.storesHistoryEntriesInState
        ? burnEntryStorage.findAll()
        : state.historyEntries,
      historyCalorieTotals: findAllCalorieTotals(),
      entryCache: {},
      weeklyEntryCache: {},
    }));
  },
}));
