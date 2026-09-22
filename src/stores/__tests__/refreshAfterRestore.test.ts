const mockDiaryState = {
  entries: [{ foodId: 'diary-food' }],
  weeklyEntries: [{ foodId: 'weekly-food' }],
  historyEntries: [{ foodId: 'history-food' }],
  refreshAfterExternalMutation: jest.fn(),
};
const mockBurnState = { refreshAfterExternalMutation: jest.fn() };
const mockTargetState = { loadCurrentTarget: jest.fn() };
const mockPreferenceState = { loadPreferences: jest.fn() };
const mockProfileState = { loadProfile: jest.fn() };
const mockFavoriteState = { favoriteFoodIds: ['favorite-food'], loadFavorites: jest.fn() };
const mockMealState = {
  comboItems: [{ foodId: 'meal-food' }],
  loadCombos: jest.fn(),
};
const mockFoodState = {
  foods: [{ id: 'stale-food' }],
  allFoods: [{ id: 'stale-food' }],
  frequentFoods: [{ id: 'frequent-food' }],
  recentFoods: [{ id: 'recent-food' }],
  loadFrequentAndRecent: jest.fn(),
  loadFoodsByIds: jest.fn(),
};

jest.mock('../diaryStore', () => ({
  useDiaryStore: { getState: () => mockDiaryState },
}));
jest.mock('../burnStore', () => ({
  useBurnStore: { getState: () => mockBurnState },
}));
jest.mock('../targetsStore', () => ({
  useTargetsStore: {
    getState: () => mockTargetState,
    setState: jest.fn(),
  },
}));
jest.mock('../preferencesStore', () => ({
  usePreferencesStore: { getState: () => mockPreferenceState },
}));
jest.mock('../userProfileStore', () => ({
  useUserProfileStore: { getState: () => mockProfileState },
}));

jest.mock('../favoriteFoodStore', () => ({
  useFavoriteFoodStore: { getState: () => mockFavoriteState },
}));
jest.mock('../mealComboStore', () => ({
  useMealComboStore: { getState: () => mockMealState },
}));
jest.mock('../foodStore', () => ({
  useFoodStore: {
    getState: () => mockFoodState,
    setState: jest.fn((next: Partial<typeof mockFoodState>) => Object.assign(mockFoodState, next)),
  },
}));
jest.mock('@/services/widget/CalorieWidget', () => ({
  refreshAndroidCalorieWidget: jest.fn(),
}));
jest.mock('@/utils/date', () => ({ localDateString: () => '2026-04-14' }));

import { useFoodStore } from '../foodStore';
import { useTargetsStore } from '../targetsStore';
import { refreshStoresAfterRestore } from '../refreshAfterRestore';

describe('refreshStoresAfterRestore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockFoodState.foods = [{ id: 'stale-food' }];
    mockFoodState.allFoods = [{ id: 'stale-food' }];
  });

  it('reconciles store snapshots and hydrates only restored referenced foods', () => {
    refreshStoresAfterRestore();

    expect(mockDiaryState.refreshAfterExternalMutation).toHaveBeenCalledTimes(1);
    expect(mockBurnState.refreshAfterExternalMutation).toHaveBeenCalledTimes(1);
    expect(useTargetsStore.setState).toHaveBeenCalledWith({ targetCache: {} });
    expect(mockTargetState.loadCurrentTarget).toHaveBeenCalledWith('2026-04-14');
    expect(mockPreferenceState.loadPreferences).toHaveBeenCalledTimes(1);
    expect(mockProfileState.loadProfile).toHaveBeenCalledTimes(1);
    expect(mockFavoriteState.loadFavorites).toHaveBeenCalledTimes(1);
    expect(mockMealState.loadCombos).toHaveBeenCalledTimes(1);
    expect(useFoodStore.setState).toHaveBeenCalledWith({ foods: [], allFoods: [] });
    expect(mockFoodState.loadFrequentAndRecent).toHaveBeenCalledTimes(1);
    expect(mockFoodState.loadFoodsByIds).toHaveBeenCalledWith([
      'diary-food',
      'weekly-food',
      'history-food',
      'favorite-food',
      'meal-food',
      'frequent-food',
      'recent-food',
    ]);
    expect(
      jest.requireMock('@/services/widget/CalorieWidget').refreshAndroidCalorieWidget
    ).toHaveBeenCalledTimes(1);
  });
});
