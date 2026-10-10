import type { DiaryEntry } from '@/types';

const mockDiaryRepository = {
  create: jest.fn(),
  delete: jest.fn(),
  findAll: jest.fn(),
  findDailyNutritionByDateRange: jest.fn(),
  findByDate: jest.fn(),
  findByDateRange: jest.fn(),
  findDateBounds: jest.fn(),
  findLastServingForFood: jest.fn(),
  update: jest.fn(),
};

function loadDiaryModules(platform: 'android' | 'ios' | 'web'): {
  DiaryRepository: jest.Mock;
  useDiaryStore: typeof import('../diaryStore').useDiaryStore;
} {
  jest.resetModules();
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
  jest.doMock('@/services/widget/CalorieWidget', () => ({
    refreshAndroidCalorieWidget: jest.fn(),
  }));
  jest.doMock('@/db/repositories/DiaryRepository', () => ({
    DiaryRepository: jest.fn(() => mockDiaryRepository),
  }));
  return {
    DiaryRepository: jest.requireMock('@/db/repositories/DiaryRepository').DiaryRepository,
    useDiaryStore: require('../diaryStore').useDiaryStore,
  };
}

function entry(
  id: string,
  date = '2026-04-14',
  quantityG = 100,
  mealType: DiaryEntry['mealType'] = 'lunch'
): DiaryEntry {
  return {
    id,
    foodId: `food-${id}`,
    date,
    mealType,
    quantityG,
    createdAt: `${date}T12:00:00.000Z`,
  };
}

describe('diaryStore history data', () => {
  beforeEach(() => {
    Object.values(mockDiaryRepository).forEach((mock) => mock.mockReset());
  });

  it.each(['android', 'ios'] as const)(
    'appends new entries and preserves an edited entry position on %s',
    (platform) => {
      const { useDiaryStore } = loadDiaryModules(platform);
      const first = entry('first');
      const second = entry('second');
      const added = { ...entry('added'), createdAt: '2026-04-14T13:00:00.000Z' };
      useDiaryStore.setState({ selectedDate: first.date, entries: [first, second] });

      useDiaryStore.getState().addEntry(added);
      expect(useDiaryStore.getState().entries).toEqual([first, second, added]);

      const edited = { ...first, quantityG: 250 };
      useDiaryStore.getState().updateEntry(edited);
      expect(useDiaryStore.getState().entries).toEqual([edited, second, added]);
      expect(mockDiaryRepository.findByDate).not.toHaveBeenCalled();
      expect(mockDiaryRepository.update).toHaveBeenCalledWith(edited);
    }
  );

  it('refreshes native history from the repository after diary mutations', () => {
    const { DiaryRepository, useDiaryStore } = loadDiaryModules('android');
    const originalEntry = entry('entry-1');
    const updatedEntry = { ...entry('entry-1', '2026-04-14', 250, 'dinner'), foodId: 'food-2' };
    const originalTotal = { date: '2026-04-14', calories: 120, protein: 8, carbs: 10, fat: 4 };
    const updatedTotal = { date: '2026-04-14', calories: 300, protein: 20, carbs: 25, fat: 9 };
    mockDiaryRepository.findDateBounds.mockReturnValue({
      startDate: '2026-04-14',
      endDate: '2026-04-14',
    });
    mockDiaryRepository.findDailyNutritionByDateRange
      .mockReturnValueOnce([])
      .mockReturnValueOnce([originalTotal])
      .mockReturnValueOnce([updatedTotal])
      .mockReturnValueOnce([]);

    useDiaryStore.getState().loadHistoryData();
    useDiaryStore.getState().addEntry(originalEntry);
    expect(useDiaryStore.getState().historyNutritionTotals).toEqual([originalTotal]);
    expect(mockDiaryRepository.findDailyNutritionByDateRange).toHaveBeenNthCalledWith(
      2,
      '2026-04-14',
      '2026-04-14'
    );

    useDiaryStore.getState().updateEntry(updatedEntry);
    expect(useDiaryStore.getState().historyNutritionTotals).toEqual([updatedTotal]);
    expect(mockDiaryRepository.update).toHaveBeenCalledWith(updatedEntry);

    useDiaryStore.getState().removeEntry(originalEntry.id);
    expect(useDiaryStore.getState().historyNutritionTotals).toEqual([]);
    expect(DiaryRepository).toHaveBeenCalled();
    expect(mockDiaryRepository.findAll).not.toHaveBeenCalled();
  });

  it('does not refresh native history totals when history has not been loaded', () => {
    const { useDiaryStore } = loadDiaryModules('android');
    const originalEntry = entry('entry-1');

    useDiaryStore.getState().addEntry(originalEntry);

    expect(useDiaryStore.getState().historyNutritionTotals).toEqual([]);
    expect(mockDiaryRepository.findDateBounds).not.toHaveBeenCalled();
    expect(mockDiaryRepository.findDailyNutritionByDateRange).not.toHaveBeenCalled();
  });

  it('reconciles selected-day, weekly, history, and cache state after an external restore', () => {
    const { useDiaryStore } = loadDiaryModules('android');
    const restoredEntry = entry('restored');
    const restoredTotal = { date: '2026-04-14', calories: 220, protein: 12, carbs: 18, fat: 8 };
    mockDiaryRepository.findByDate.mockReturnValue([restoredEntry]);
    mockDiaryRepository.findByDateRange.mockReturnValue([restoredEntry]);
    mockDiaryRepository.findDateBounds.mockReturnValue({
      startDate: '2026-04-14',
      endDate: '2026-04-14',
    });
    mockDiaryRepository.findDailyNutritionByDateRange.mockReturnValue([restoredTotal]);
    useDiaryStore.setState({
      selectedDate: '2026-04-14',
      entries: [],
      weeklyEntries: [],
      historyLoaded: true,
      entryCache: { '2026-04-14': [] },
      weeklyEntryCache: { '2026-04-14': [] },
    });

    useDiaryStore.getState().refreshAfterExternalMutation();

    expect(useDiaryStore.getState()).toMatchObject({
      entries: [restoredEntry],
      weeklyEntries: [restoredEntry],
      historyNutritionTotals: [restoredTotal],
      entryCache: {},
      weeklyEntryCache: {},
    });
    expect(mockDiaryRepository.findByDate).toHaveBeenCalledWith('2026-04-14');
    expect(mockDiaryRepository.findByDateRange).toHaveBeenCalledWith('2026-04-08', '2026-04-14');
  });

  it('returns the last logged serving for a native food', () => {
    const { useDiaryStore } = loadDiaryModules('android');
    const lastServing = {
      quantityG: 30,
      servingQuantity: 2,
      servingUnit: 'tbsp',
      mealType: 'breakfast',
    };
    mockDiaryRepository.findLastServingForFood.mockReturnValue(lastServing);

    expect(useDiaryStore.getState().getLastServingForFood('food-1')).toEqual(lastServing);
    expect(mockDiaryRepository.findLastServingForFood).toHaveBeenCalledWith('food-1');
  });

  it('loads only the requested date range for planning prompts', () => {
    const { useDiaryStore } = loadDiaryModules('android');
    const recentEntry = entry('entry-1', '2026-04-14');
    mockDiaryRepository.findByDateRange.mockReturnValue([recentEntry]);

    expect(useDiaryStore.getState().getEntriesByDateRange('2026-04-01', '2026-04-14')).toEqual([
      recentEntry,
    ]);
    expect(mockDiaryRepository.findByDateRange).toHaveBeenCalledWith('2026-04-01', '2026-04-14');
    expect(mockDiaryRepository.findAll).not.toHaveBeenCalled();
  });

  it('prefetches a day without changing the selected diary date', () => {
    const { useDiaryStore } = loadDiaryModules('android');
    const prefetchedEntry = entry('entry-2', '2026-04-15');
    mockDiaryRepository.findByDate.mockReturnValue([prefetchedEntry]);

    useDiaryStore.setState({
      entries: [],
      selectedDate: '2026-04-14',
      entryCache: {},
      weeklyEntryCache: {},
    });

    useDiaryStore.getState().prefetchEntriesForDate('2026-04-15');

    expect(useDiaryStore.getState().selectedDate).toBe('2026-04-14');
    expect(useDiaryStore.getState().entries).toEqual([]);
    expect(mockDiaryRepository.findByDate).toHaveBeenCalledWith('2026-04-15');

    mockDiaryRepository.findByDate.mockClear();
    useDiaryStore.getState().loadEntriesForDate('2026-04-15');

    expect(useDiaryStore.getState().selectedDate).toBe('2026-04-15');
    expect(useDiaryStore.getState().entries).toEqual([prefetchedEntry]);
    expect(mockDiaryRepository.findByDate).not.toHaveBeenCalled();
  });

  it('updates native weekly entries in memory after known diary mutations', () => {
    const { useDiaryStore } = loadDiaryModules('android');
    const originalEntry = entry('entry-1');
    const updatedEntry = entry('entry-1', '2026-04-14', 250, 'dinner');

    mockDiaryRepository.findAll.mockReturnValue([]);

    useDiaryStore.setState({ selectedDate: '2026-04-14' });

    useDiaryStore.getState().addEntry(originalEntry);
    expect(useDiaryStore.getState().weeklyEntries).toEqual([originalEntry]);
    expect(mockDiaryRepository.findByDateRange).not.toHaveBeenCalled();

    useDiaryStore.getState().updateEntry(updatedEntry);
    expect(useDiaryStore.getState().weeklyEntries).toEqual([updatedEntry]);

    useDiaryStore.getState().removeEntry(originalEntry.id);
    expect(useDiaryStore.getState().weeklyEntries).toEqual([]);
    expect(mockDiaryRepository.findByDateRange).not.toHaveBeenCalled();
  });

  it('refreshes only affected nutrition dates for known native delete mutations', () => {
    const { useDiaryStore } = loadDiaryModules('android');
    const originalEntry = entry('entry-1');
    mockDiaryRepository.findDailyNutritionByDateRange.mockReturnValue([]);

    useDiaryStore.setState({
      selectedDate: '2026-04-14',
      entries: [originalEntry],
      weeklyEntries: [originalEntry],
      historyLoaded: true,
      historyNutritionTotals: [
        { date: '2026-04-14', calories: 120, protein: 8, carbs: 10, fat: 4 },
      ],
    });

    useDiaryStore.getState().removeEntry(originalEntry.id);

    expect(mockDiaryRepository.findDateBounds).not.toHaveBeenCalled();
    expect(mockDiaryRepository.findDailyNutritionByDateRange).toHaveBeenCalledWith(
      '2026-04-14',
      '2026-04-14'
    );
  });
});
