import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { useDiaryStore } from './diaryStore';
import { useFavoriteFoodStore } from './favoriteFoodStore';
import { useFoodStore } from './foodStore';
import { useMealComboStore } from './mealComboStore';

/** Reconcile nutrition after a committed seed/branded install, update, or removal. */
export function refreshStoresAfterDatasetCommit(): void {
  useDiaryStore.getState().refreshAfterExternalMutation();
  useFoodStore.getState().loadFrequentAndRecent();

  const diary = useDiaryStore.getState();
  const food = useFoodStore.getState();
  useFoodStore
    .getState()
    .reloadCachedFoods([
      ...diary.entries.map((entry) => entry.foodId),
      ...diary.weeklyEntries.map((entry) => entry.foodId),
      ...diary.historyEntries.map((entry) => entry.foodId),
      ...useFavoriteFoodStore.getState().favoriteFoodIds,
      ...useMealComboStore.getState().comboItems.map((item) => item.foodId),
      ...food.frequentFoods.map((item) => item.id),
      ...food.recentFoods.map((item) => item.id),
    ]);

  refreshAndroidCalorieWidget();
}
