import type { DiaryEntry, Food } from '@/types';

const mockFoodStorage = {
  findByIds: jest.fn(),
  findAllPortable: jest.fn(),
  getUsageStats: jest.fn(() => new Map()),
  getHiddenRecentFoodIds: jest.fn(() => []),
  findFrequent: jest.fn(() => []),
  findRecent: jest.fn(() => []),
};
const mockDiaryStorage = {
  providesNutritionTotals: true,
  storesHistoryEntriesInState: false,
  findByDate: jest.fn(),
  findByDateRange: jest.fn(),
  findDateBounds: jest.fn(),
  findDailyNutritionByDateRange: jest.fn(),
  findAll: jest.fn(),
};
jest.mock('@/stores/storageRepositories', () => ({
  createFoodStorage: () => mockFoodStorage,
  createDiaryEntryStorage: () => mockDiaryStorage,
}));
jest.mock('@/stores/favoriteFoodStore', () => ({
  useFavoriteFoodStore: { getState: () => ({ favoriteFoodIds: ['favorite'] }) },
}));
jest.mock('@/stores/mealComboStore', () => ({
  useMealComboStore: { getState: () => ({ comboItems: [{ foodId: 'meal-food' }] }) },
}));
jest.mock('@/services/widget/CalorieWidget', () => ({
  refreshAndroidCalorieWidget: jest.fn(),
}));

const { useDiaryStore } = require('../diaryStore') as typeof import('../diaryStore');
const { useFoodStore } = require('../foodStore') as typeof import('../foodStore');
const { refreshStoresAfterDatasetCommit } =
  require('../refreshAfterDatasetCommit') as typeof import('../refreshAfterDatasetCommit');
const { refreshAndroidCalorieWidget } = jest.requireMock('@/services/widget/CalorieWidget');

const date = '2026-10-07';
const entry: DiaryEntry = {
  id: 'entry',
  foodId: 'referenced',
  date,
  mealType: 'breakfast',
  quantityG: 50,
  createdAt: `${date}T08:00:00Z`,
};
const food: Food = {
  id: 'referenced',
  name: 'Oats',
  caloriesPer100g: 100,
  proteinPer100g: 1,
  carbsPer100g: 2,
  fatPer100g: 3,
  servingSizeG: 100,
  barcode: null,
  source: 'usda',
  createdAt: `${date}T08:00:00Z`,
};

it.each(['usda', 'branded_database'] as const)(
  'rehydrates %s nutrition, weekly/history views, and widget without loading the library',
  (source) => {
    jest.clearAllMocks();
    const updated = { ...food, source, caloriesPer100g: 300, proteinPer100g: 10 };
    useFoodStore.setState({
      allFoods: [
        { ...food, source },
        { ...food, id: 'removed' },
      ],
      foods: [food],
    });
    useDiaryStore.setState({
      selectedDate: date,
      entries: [entry],
      weeklyEntries: [entry],
      historyLoaded: true,
      historyEntries: [],
      historyNutritionTotals: [],
      entryCache: { [date]: [entry] },
      weeklyEntryCache: { [date]: [entry] },
    });
    mockFoodStorage.findByIds.mockReturnValue([updated]);
    mockDiaryStorage.findByDate.mockReturnValue([entry]);
    mockDiaryStorage.findByDateRange.mockReturnValue([entry]);
    mockDiaryStorage.findDateBounds.mockReturnValue({ startDate: date, endDate: date });
    const totals = [{ date, calories: 150, protein: 5, carbs: 1, fat: 1.5 }];
    mockDiaryStorage.findDailyNutritionByDateRange.mockReturnValue(totals);

    refreshStoresAfterDatasetCommit();

    expect(mockFoodStorage.findByIds).toHaveBeenCalledWith([
      'referenced',
      'removed',
      'favorite',
      'meal-food',
    ]);
    expect(mockFoodStorage.findAllPortable).not.toHaveBeenCalled();
    expect(useFoodStore.getState().allFoods).toEqual([updated]);
    // Diary and weekly totals use the same food cache; focus/date navigation needs no restart.
    for (const entries of [
      useDiaryStore.getState().entries,
      useDiaryStore.getState().weeklyEntries,
    ]) {
      expect(
        (entries[0].quantityG * useFoodStore.getState().allFoods[0].caloriesPer100g) / 100
      ).toBe(150);
    }
    expect(useDiaryStore.getState().historyNutritionTotals).toEqual(totals);
    expect(useDiaryStore.getState().entryCache).toEqual({});
    expect(useDiaryStore.getState().weeklyEntryCache).toEqual({});
    expect(mockDiaryStorage.findAll).not.toHaveBeenCalled();
    expect(refreshAndroidCalorieWidget).toHaveBeenCalledTimes(1);
  }
);

it('does not eagerly load history when the user has not opened it', () => {
  jest.clearAllMocks();
  useDiaryStore.setState({ historyLoaded: false, historyEntries: [], historyNutritionTotals: [] });
  refreshStoresAfterDatasetCommit();
  expect(mockDiaryStorage.findDateBounds).not.toHaveBeenCalled();
  expect(mockDiaryStorage.findDailyNutritionByDateRange).not.toHaveBeenCalled();
  expect(mockDiaryStorage.findAll).not.toHaveBeenCalled();
  expect(useDiaryStore.getState().historyLoaded).toBe(false);
});
