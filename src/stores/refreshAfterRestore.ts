import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { localDateString } from '@/utils/date';
import { useBurnStore } from './burnStore';
import { useDiaryStore } from './diaryStore';
import { useFavoriteFoodStore } from './favoriteFoodStore';
import { useFoodStore } from './foodStore';
import { useMealComboStore } from './mealComboStore';
import { usePreferencesStore } from './preferencesStore';
import { useTargetsStore } from './targetsStore';
import { useUserProfileStore } from './userProfileStore';

/** Reconcile repository-backed stores after an import writes outside their mutation actions. */
export function refreshStoresAfterRestore(): void {
  useDiaryStore.getState().refreshAfterExternalMutation();
  useBurnStore.getState().refreshAfterExternalMutation();

  useTargetsStore.setState({ targetCache: {} });
  useTargetsStore.getState().loadCurrentTarget(localDateString());
  usePreferencesStore.getState().loadPreferences();
  useUserProfileStore.getState().loadProfile();
  useFavoriteFoodStore.getState().loadFavorites();
  useMealComboStore.getState().loadCombos();

  // Overwrite restores can remove previously cached foods. Reset the bounded UI cache, then
  // hydrate only foods referenced by currently rendered or ranked data instead of the full table.
  useFoodStore.setState({ foods: [], allFoods: [] });
  useFoodStore.getState().loadFrequentAndRecent();

  const diary = useDiaryStore.getState();
  const favorites = useFavoriteFoodStore.getState();
  const meals = useMealComboStore.getState();
  const food = useFoodStore.getState();
  useFoodStore
    .getState()
    .loadFoodsByIds([
      ...new Set([
        ...diary.entries.map((entry) => entry.foodId),
        ...diary.weeklyEntries.map((entry) => entry.foodId),
        ...diary.historyEntries.map((entry) => entry.foodId),
        ...favorites.favoriteFoodIds,
        ...meals.comboItems.map((item) => item.foodId),
        ...food.frequentFoods.map((item) => item.id),
        ...food.recentFoods.map((item) => item.id),
      ]),
    ]);

  refreshAndroidCalorieWidget();
}
