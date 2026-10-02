import type { BurnEntry } from '@/types';
import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';

const mockBurnRepository = {
  create: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  deleteDailyHealthEntriesByDateExcept: jest.fn(() => false),
  clearDeletedHealthEntry: jest.fn(),
  findAll: jest.fn(),
  findDailyCaloriesByDateRange: jest.fn(),
  findByDate: jest.fn(),
  findByDateRange: jest.fn(),
  findDateBounds: jest.fn(),
  isHealthEntryDeleted: jest.fn(),
  markHealthEntryDeleted: jest.fn(),
};

function loadBurnModules(platform: 'android' | 'web'): {
  BurnRepository: jest.Mock;
  useBurnStore: typeof import('../burnStore').useBurnStore;
  clearWebBurnEntriesForTests: typeof import('../webBurnEntries').clearWebBurnEntriesForTests;
} {
  jest.resetModules();
  jest.dontMock('react-native');
  jest.dontMock('react-native/Libraries/Utilities/Platform');
  jest.doMock('react-native', () => ({
    __esModule: true,
    Platform: { OS: platform },
  }));
  jest.doMock('react-native/Libraries/Utilities/Platform', () => ({
    __esModule: true,
    default: { OS: platform },
    OS: platform,
  }));
  jest.doMock('@/db/database', () => ({
    getDatabase: jest.fn(() => ({})),
  }));
  jest.doMock('@/db/repositories/BurnRepository', () => ({
    BurnRepository: jest.fn(() => mockBurnRepository),
  }));
  jest.doMock('@/services/widget/CalorieWidget', () => ({
    refreshAndroidCalorieWidget: jest.fn(),
  }));
  return {
    BurnRepository: jest.requireMock('@/db/repositories/BurnRepository').BurnRepository,
    useBurnStore: require('../burnStore').useBurnStore,
    clearWebBurnEntriesForTests: require('../webBurnEntries').clearWebBurnEntriesForTests,
  };
}

function entry(id: string, date = '2026-04-14'): BurnEntry {
  return {
    id,
    name: 'Walking',
    date,
    durationMinutes: 30,
    caloriesBurned: 105,
    createdAt: `${date}T12:00:00.000Z`,
  };
}

describe('burnStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBurnRepository.findAll.mockReset();
    mockBurnRepository.findDailyCaloriesByDateRange.mockReset();
    mockBurnRepository.findByDate.mockReset();
    mockBurnRepository.findByDateRange.mockReset();
    mockBurnRepository.findDateBounds.mockReset();
    mockBurnRepository.isHealthEntryDeleted.mockReset();
    mockBurnRepository.isHealthEntryDeleted.mockReturnValue(false);
  });

  it('loads and mutates native burn entries through the repository', () => {
    const { BurnRepository, useBurnStore } = loadBurnModules('android');
    const { refreshAndroidCalorieWidget } = jest.requireMock('@/services/widget/CalorieWidget');
    const burn = entry('burn-1');
    mockBurnRepository.findByDate.mockReturnValue([burn]);

    useBurnStore.getState().loadEntriesForDate('2026-04-14');
    expect(useBurnStore.getState().entries).toEqual([burn]);

    useBurnStore.getState().addEntry(entry('burn-2'));
    useBurnStore.getState().updateEntry({
      ...burn,
      name: 'Walking uphill',
      durationMinutes: 45,
      caloriesBurned: 160,
    });
    useBurnStore.getState().removeEntry('burn-1');

    expect(mockBurnRepository.create).toHaveBeenCalled();
    expect(mockBurnRepository.update).toHaveBeenCalledWith({
      ...burn,
      name: 'Walking uphill',
      durationMinutes: 45,
      caloriesBurned: 160,
    });
    expect(mockBurnRepository.delete).toHaveBeenCalledWith('burn-1');
    expect(BurnRepository).toHaveBeenCalled();
    expect(refreshAndroidCalorieWidget).toHaveBeenCalledTimes(3);
  });

  it('reads the sync window directly from native storage without changing selected data', () => {
    const { useBurnStore } = loadBurnModules('android');
    const burn = entry('health-test', '2026-04-14');
    mockBurnRepository.findByDateRange.mockReturnValue([burn]);
    const previous = useBurnStore.getState();
    expect(previous.getEntriesByDateRange('2026-03-16', '2026-04-14')).toEqual([burn]);
    expect(mockBurnRepository.findByDateRange).toHaveBeenCalledWith('2026-03-16', '2026-04-14');
    expect(useBurnStore.getState()).toBe(previous);
    expect(mockBurnRepository.findAll).not.toHaveBeenCalled();
  });

  it('prefetches burn entries without changing the selected burn date', () => {
    const { useBurnStore } = loadBurnModules('android');
    const prefetchedEntry = entry('burn-2', '2026-04-15');
    mockBurnRepository.findByDate.mockReturnValue([prefetchedEntry]);

    useBurnStore.setState({
      entries: [],
      selectedDate: '2026-04-14',
      entryCache: {},
      weeklyEntryCache: {},
    });

    useBurnStore.getState().prefetchEntriesForDate('2026-04-15');

    expect(useBurnStore.getState().selectedDate).toBe('2026-04-14');
    expect(useBurnStore.getState().entries).toEqual([]);
    expect(mockBurnRepository.findByDate).toHaveBeenCalledWith('2026-04-15');

    mockBurnRepository.findByDate.mockClear();
    useBurnStore.getState().loadEntriesForDate('2026-04-15');

    expect(useBurnStore.getState().selectedDate).toBe('2026-04-15');
    expect(useBurnStore.getState().entries).toEqual([prefetchedEntry]);
    expect(mockBurnRepository.findByDate).not.toHaveBeenCalled();
  });

  it('prefetches weekly burn entries without replacing visible weekly data', () => {
    const { useBurnStore } = loadBurnModules('android');
    const visibleEntry = entry('burn-visible', '2026-04-14');
    const prefetchedEntry = entry('burn-prefetched', '2026-04-15');
    mockBurnRepository.findByDateRange.mockReturnValue([prefetchedEntry]);

    useBurnStore.setState({
      selectedDate: '2026-04-14',
      weeklyEntries: [visibleEntry],
      weeklyEntryCache: {},
    });

    useBurnStore.getState().prefetchWeeklyData('2026-04-15');

    expect(useBurnStore.getState().weeklyEntries).toEqual([visibleEntry]);
    expect(mockBurnRepository.findByDateRange).toHaveBeenCalledWith('2026-04-09', '2026-04-15');

    mockBurnRepository.findByDateRange.mockClear();
    useBurnStore.getState().loadWeeklyData('2026-04-15');

    expect(useBurnStore.getState().weeklyEntries).toEqual([prefetchedEntry]);
    expect(mockBurnRepository.findByDateRange).not.toHaveBeenCalled();
  });

  it('stores web burn entries by date and week', () => {
    jest.resetModules();
    const {
      addWebBurnEntry,
      clearWebBurnEntriesForTests,
      findAllWebBurnEntries,
      findWebBurnEntriesByDate,
      findWebBurnEntriesByDateRange,
      updateWebBurnEntry,
    } = require('../webBurnEntries') as typeof import('../webBurnEntries');
    clearWebBurnEntriesForTests();

    addWebBurnEntry(entry('burn-1', '2026-04-14'));
    addWebBurnEntry(entry('burn-2', '2026-04-13'));
    updateWebBurnEntry({
      ...entry('burn-1', '2026-04-14'),
      name: 'Cycling',
      caloriesBurned: 150,
    });

    expect(findWebBurnEntriesByDate('2026-04-14').map((burn) => burn.id)).toEqual(['burn-1']);
    expect(findWebBurnEntriesByDate('2026-04-14')[0]).toMatchObject({
      name: 'Cycling',
      caloriesBurned: 150,
    });
    expect(
      findWebBurnEntriesByDateRange('2026-04-08', '2026-04-14').map((burn) => burn.id)
    ).toEqual(['burn-2', 'burn-1']);
    expect(findAllWebBurnEntries().map((burn) => burn.id)).toEqual(['burn-2', 'burn-1']);
  });

  it('loads native burn history from the repository', () => {
    const { useBurnStore } = loadBurnModules('android');
    const burnTotal = { date: '2026-04-14', caloriesBurned: 105 };
    mockBurnRepository.findDateBounds.mockReturnValue({
      startDate: '2026-04-14',
      endDate: '2026-04-14',
    });
    mockBurnRepository.findDailyCaloriesByDateRange.mockReturnValue([burnTotal]);

    useBurnStore.getState().loadHistoryData();

    expect(useBurnStore.getState().historyCalorieTotals).toEqual([burnTotal]);
    expect(useBurnStore.getState().historyEntries).toEqual([]);
    expect(mockBurnRepository.findAll).not.toHaveBeenCalled();
  });

  it('loads persisted web burn entries after the module is reloaded', () => {
    installMockLocalStorage();
    jest.resetModules();
    const { addWebBurnEntry, clearWebBurnEntriesForTests } =
      require('../webBurnEntries') as typeof import('../webBurnEntries');
    clearWebBurnEntriesForTests();

    addWebBurnEntry(entry('burn-persisted', '2026-04-14'));

    jest.resetModules();
    const reloaded = require('../webBurnEntries') as typeof import('../webBurnEntries');

    expect(reloaded.findWebBurnEntriesByDate('2026-04-14').map((burn) => burn.id)).toEqual([
      'burn-persisted',
    ]);
    reloaded.clearWebBurnEntriesForTests();
  });

  it('imports health calorie readings with a stable burn entry id', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');

    const imported = useBurnStore.getState().importHealthReadings('2026-04-14', [
      { type: 'active_calories', value: 120.4, date: '2026-04-14', source: 'Google Fit' },
      { type: 'steps', value: 3000, date: '2026-04-14', source: 'Google Fit' },
    ]);

    expect(imported).toMatchObject({
      id: 'health-google-fit-2026-04-14',
      name: 'Health Connect active calories',
      caloriesBurned: 120,
      sourceType: 'synced_active_calories',
      sourceName: 'Google Fit',
    });
    expect(useBurnStore.getState().entries).toHaveLength(1);

    useBurnStore
      .getState()
      .importHealthReadings('2026-04-14', [
        { type: 'active_calories', value: 225, date: '2026-04-14', source: 'Google Fit' },
      ]);

    expect(useBurnStore.getState().entries).toMatchObject([
      {
        id: 'health-google-fit-2026-04-14',
        caloriesBurned: 225,
      },
    ]);
  });

  it('updates one stable Apple Health entry when the same day syncs again', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');

    useBurnStore
      .getState()
      .importHealthReadings('2026-04-14', [
        { type: 'total_calories', value: 1800, date: '2026-04-14', source: 'Apple Health' },
      ]);
    const updated = useBurnStore
      .getState()
      .importHealthReadings('2026-04-14', [
        { type: 'total_calories', value: 1950, date: '2026-04-14', source: 'Apple Health' },
      ]);

    expect(updated).toMatchObject({
      id: 'health-apple-health-2026-04-14',
      name: 'Apple Health TDEE offset',
      caloriesBurned: 1950,
      sourceType: 'synced_total_calories',
    });
    expect(useBurnStore.getState().entries).toHaveLength(1);
  });

  it('replaces the previous Health Connect source without duplicating the day', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');
    const manual = entry('burn-manual');
    useBurnStore.getState().addEntry(manual);

    useBurnStore.getState().importHealthReadings('2026-04-14', [
      {
        type: 'active_calories',
        value: 120,
        date: '2026-04-14',
        source: 'Google Fit via Health Connect',
      },
    ]);
    useBurnStore.getState().importHealthReadings('2026-04-14', [
      {
        type: 'active_calories',
        value: 225,
        date: '2026-04-14',
        source: 'Fitbit via Health Connect',
      },
    ]);

    expect(useBurnStore.getState().entries).toMatchObject([
      { id: 'burn-manual' },
      {
        id: 'health-fitbit-via-health-connect-2026-04-14',
        sourceName: 'Fitbit via Health Connect',
        caloriesBurned: 225,
      },
    ]);

    useBurnStore.getState().importHealthReadings('2026-04-14', [
      {
        type: 'active_calories',
        value: 135,
        date: '2026-04-14',
        source: 'Google Fit via Health Connect',
      },
    ]);

    expect(useBurnStore.getState().entries).toMatchObject([
      { id: 'burn-manual' },
      {
        id: 'health-google-fit-via-health-connect-2026-04-14',
        sourceName: 'Google Fit via Health Connect',
        caloriesBurned: 135,
      },
    ]);
  });

  it('removes the previous source when the selected source has no calories for the day', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');

    useBurnStore.getState().importHealthReadings('2026-04-14', [
      {
        type: 'active_calories',
        value: 120,
        date: '2026-04-14',
        source: 'Google Fit via Health Connect',
      },
    ]);
    mockBurnRepository.deleteDailyHealthEntriesByDateExcept.mockReturnValueOnce(true);

    expect(useBurnStore.getState().importHealthReadings('2026-04-14', [])).toBeNull();
    expect(useBurnStore.getState().entries).toEqual([]);
  });

  it('prefers total health calories over active calories for the same import', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');

    const imported = useBurnStore.getState().importHealthReadings('2026-04-14', [
      { type: 'active_calories', value: 350, date: '2026-04-14', source: 'Garmin Health Connect' },
      { type: 'total_calories', value: 2200, date: '2026-04-14', source: 'Garmin Health Connect' },
    ]);

    expect(imported).toMatchObject({
      id: 'health-garmin-health-connect-2026-04-14',
      name: 'Health Connect TDEE offset',
      caloriesBurned: 2200,
      sourceType: 'synced_total_calories',
      sourceName: 'Garmin Health Connect',
    });
  });

  it('uses health reading source sync time for synced total calorie entries', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');

    const imported = useBurnStore.getState().importHealthReadings('2026-04-14', [
      {
        type: 'total_calories',
        value: 2200,
        date: '2026-04-14',
        source: 'Garmin Health Connect',
        endAt: '2026-04-15T00:00:00.000Z',
        sourceSyncedAt: '2026-04-14T18:15:00.000Z',
      },
    ]);

    expect(imported).toMatchObject({
      syncedAt: '2026-04-14T18:15:00.000Z',
      createdAt: '2026-04-14T18:15:00.000Z',
    });
  });

  it('keeps Health Connect sync details on imported burn entries', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');

    const imported = useBurnStore.getState().importHealthReadings('2026-04-14', [
      {
        type: 'total_calories',
        value: 2182,
        date: '2026-04-14',
        source: 'Garmin Health Connect',
        syncDetails: [
          {
            recordType: 'TotalCaloriesBurned',
            startTime: '2026-04-14T00:00:00.000Z',
            endTime: '2026-04-14T17:22:00.000Z',
            calories: 1433,
            source: 'com.garmin.android.apps.connectmobile',
            modifiedAt: '2026-04-14T17:23:00.000Z',
            usedInImport: true,
          },
        ],
      },
    ]);

    expect(imported?.syncDetails).toEqual([
      {
        recordType: 'TotalCaloriesBurned',
        startTime: '2026-04-14T00:00:00.000Z',
        endTime: '2026-04-14T17:22:00.000Z',
        calories: 1433,
        source: 'com.garmin.android.apps.connectmobile',
        modifiedAt: '2026-04-14T17:23:00.000Z',
        usedInImport: true,
      },
    ]);
    expect(imported?.durationMinutes).toBe(1042);
  });

  it('keeps synced total calorie entries on the imported Health Connect date', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-15');

    const imported = useBurnStore.getState().importHealthReadings('2026-04-15', [
      {
        type: 'total_calories',
        value: 2200,
        date: '2026-04-15',
        source: 'Garmin Health Connect',
        endAt: '2026-04-15T23:59:59.000Z',
        sourceSyncedAt: '2026-04-14T18:15:00.000Z',
      },
    ]);

    expect(imported).toMatchObject({
      id: 'health-garmin-health-connect-2026-04-15',
      date: '2026-04-15',
      syncedAt: '2026-04-14T18:15:00.000Z',
      createdAt: '2026-04-14T18:15:00.000Z',
    });
    expect(useBurnStore.getState().entries).toMatchObject([
      {
        id: 'health-garmin-health-connect-2026-04-15',
        caloriesBurned: 2200,
      },
    ]);
  });

  it.each([
    ['Health Connect', 'Google Fit'],
    ['Apple Health', 'Apple Health'],
  ])('persists a negative %s calorie offset without clamping', (_provider, source) => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');

    const imported = useBurnStore
      .getState()
      .importHealthReadings('2026-04-14', [
        { type: 'active_calories', value: -200, date: '2026-04-14', source },
      ]);

    expect(imported?.caloriesBurned).toBe(-200);
    expect(useBurnStore.getState().entries[0]?.caloriesBurned).toBe(-200);
  });

  it('ignores health readings without positive calories for the selected date', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');

    const imported = useBurnStore.getState().importHealthReadings('2026-04-14', [
      { type: 'active_calories', value: 0, date: '2026-04-14', source: 'Google Fit' },
      { type: 'total_calories', value: 2200, date: '2026-04-15', source: 'Google Fit' },
      { type: 'steps', value: 4000, date: '2026-04-14', source: 'Google Fit' },
    ]);

    expect(imported).toBeNull();
    expect(useBurnStore.getState().entries).toEqual([]);
  });

  it('updates cached weekly and history health entries when imports are refreshed', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    const { addWebBurnEntry } = require('../webBurnEntries') as typeof import('../webBurnEntries');
    clearWebBurnEntriesForTests();
    const olderBurn = entry('burn-older', '2026-04-13');
    const previousImport = {
      ...entry('health-google-fit-2026-04-14', '2026-04-14'),
      caloriesBurned: 120,
    };
    addWebBurnEntry(olderBurn);
    addWebBurnEntry(previousImport);

    useBurnStore.setState({
      selectedDate: '2026-04-14',
      entries: [previousImport],
      weeklyEntries: [previousImport, olderBurn],
      historyEntries: [previousImport, olderBurn],
      entryCache: { '2026-04-14': [previousImport] },
      weeklyEntryCache: { '2026-04-14': [previousImport] },
    });

    const imported = useBurnStore
      .getState()
      .importHealthReadings('2026-04-14', [
        { type: 'active_calories', value: 225, date: '2026-04-14', source: 'Google Fit' },
      ]);

    expect(imported).toMatchObject({
      id: 'health-google-fit-2026-04-14',
      caloriesBurned: 225,
    });
    expect(useBurnStore.getState().entryCache).toEqual({});
    expect(useBurnStore.getState().weeklyEntryCache).toEqual({});
    expect(useBurnStore.getState().entries).toMatchObject([
      { id: 'health-google-fit-2026-04-14', caloriesBurned: 225 },
    ]);
    expect(useBurnStore.getState().weeklyEntries).toMatchObject([
      { id: 'burn-older' },
      { id: 'health-google-fit-2026-04-14', caloriesBurned: 225 },
    ]);
    expect(useBurnStore.getState().historyEntries).toMatchObject([
      { id: 'burn-older' },
      { id: 'health-google-fit-2026-04-14', caloriesBurned: 225 },
    ]);
  });

  it('does not recreate a deleted health entry unless the import is forced', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');

    useBurnStore
      .getState()
      .importHealthReadings('2026-04-14', [
        { type: 'active_calories', value: 120, date: '2026-04-14', source: 'Google Fit' },
      ]);
    useBurnStore.getState().removeEntry('health-google-fit-2026-04-14');

    const automaticImport = useBurnStore
      .getState()
      .importHealthReadings('2026-04-14', [
        { type: 'active_calories', value: 225, date: '2026-04-14', source: 'Google Fit' },
      ]);

    expect(automaticImport).toBeNull();
    expect(useBurnStore.getState().entries).toEqual([]);

    const forcedImport = useBurnStore
      .getState()
      .importHealthReadings(
        '2026-04-14',
        [{ type: 'active_calories', value: 225, date: '2026-04-14', source: 'Google Fit' }],
        { force: true }
      );

    expect(forcedImport).toMatchObject({
      id: 'health-google-fit-2026-04-14',
      caloriesBurned: 225,
    });
    expect(useBurnStore.getState().entries).toHaveLength(1);
  });

  it('upserts individual Garmin activity entries without recreating deleted activities', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');
    const activity = {
      ...entry('garmin-activity-run-1'),
      name: 'Morning run',
      caloriesBurned: 320,
      sourceType: 'synced_active_calories' as const,
      sourceName: 'Garmin',
    };

    expect(useBurnStore.getState().importHealthBurnEntries([activity])).toEqual([activity]);
    expect(useBurnStore.getState().entries).toMatchObject([
      { id: 'garmin-activity-run-1', name: 'Morning run', caloriesBurned: 320 },
    ]);

    useBurnStore.getState().removeEntry(activity.id);
    expect(useBurnStore.getState().importHealthBurnEntries([activity])).toEqual([]);
    expect(useBurnStore.getState().entries).toEqual([]);

    expect(useBurnStore.getState().importHealthBurnEntries([activity], { force: true })).toEqual([
      activity,
    ]);
  });

  it('records deleted native health entries before removing them', () => {
    const { useBurnStore } = loadBurnModules('android');

    useBurnStore.getState().removeEntry('health-google-fit-2026-04-14');

    expect(mockBurnRepository.markHealthEntryDeleted).toHaveBeenCalledWith(
      'health-google-fit-2026-04-14',
      expect.any(String)
    );
    expect(mockBurnRepository.delete).toHaveBeenCalledWith('health-google-fit-2026-04-14');
  });

  it('updates web burn entries in state and persisted storage', () => {
    const { useBurnStore, clearWebBurnEntriesForTests } = loadBurnModules('web');
    clearWebBurnEntriesForTests();
    useBurnStore.getState().loadEntriesForDate('2026-04-14');

    const original = entry('burn-edit', '2026-04-14');
    useBurnStore.getState().addEntry(original);

    useBurnStore.getState().updateEntry({
      ...original,
      name: 'Cycling',
      durationMinutes: 40,
      caloriesBurned: 180,
    });

    expect(useBurnStore.getState().entries).toMatchObject([
      {
        id: 'burn-edit',
        name: 'Cycling',
        durationMinutes: 40,
        caloriesBurned: 180,
      },
    ]);
  });

  it('does not record manually-created native burn entries as deleted health entries', () => {
    const { useBurnStore } = loadBurnModules('android');

    useBurnStore.getState().removeEntry('burn-manual');

    expect(mockBurnRepository.markHealthEntryDeleted).not.toHaveBeenCalled();
    expect(mockBurnRepository.delete).toHaveBeenCalledWith('burn-manual');
  });
});
