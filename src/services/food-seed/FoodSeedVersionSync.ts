import {
  FoodSeedVersionService,
  isFoodSeedVersionSupported,
  resolveFoodSeedVersion,
} from './FoodSeedVersionService';
import { useFoodStore } from '@/stores/foodStore';
import { usePreferencesStore } from '@/stores/preferencesStore';

export async function synchronizeFoodSeedVersion(
  service = new FoodSeedVersionService()
): Promise<void> {
  const preferences = usePreferencesStore.getState();
  const index = await service.fetchIndex();
  const version = resolveFoodSeedVersion(index, preferences.preferences.foodSeedVersionId);
  if (!version || !isFoodSeedVersionSupported(version)) return;

  const installed = await service.installVersion(version);
  preferences.setFoodSeedVersionPreference(version.versionId);
  if (installed) {
    useFoodStore.getState().loadFrequentAndRecent();
  }
}
