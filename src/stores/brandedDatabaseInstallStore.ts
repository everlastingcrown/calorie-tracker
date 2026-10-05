import { create } from 'zustand';
import type {
  BrandedFoodDatabaseManifestItem,
  BrandedFoodDatabaseProgress,
} from '@/services/food-database/BrandedFoodDatabaseService';

// Device-only foreground work. Never persist this state or include it in backups.
export interface ActiveBrandedDatabaseInstall {
  database: BrandedFoodDatabaseManifestItem;
  progress: BrandedFoodDatabaseProgress | null;
  cancel: () => void;
  finished: Promise<void>;
}

export const useBrandedDatabaseInstallStore = create<{
  active: ActiveBrandedDatabaseInstall | null;
}>(() => ({ active: null }));

export function trackBrandedDatabaseInstall(
  database: BrandedFoodDatabaseManifestItem,
  abort: () => void
) {
  let resolveFinished!: () => void;
  const finished = new Promise<void>((resolve) => {
    resolveFinished = resolve;
  });
  const updateProgress = (progress: BrandedFoodDatabaseProgress) => {
    const active = useBrandedDatabaseInstallStore.getState().active;
    if (active?.finished === finished) {
      useBrandedDatabaseInstallStore.setState({ active: { ...active, progress } });
    }
  };
  useBrandedDatabaseInstallStore.setState({
    active: {
      database,
      progress: null,
      finished,
      cancel: () => {
        updateProgress({ stage: 'cancelling' });
        abort();
      },
    },
  });
  return {
    updateProgress,
    finish: () => {
      if (useBrandedDatabaseInstallStore.getState().active?.finished === finished) {
        useBrandedDatabaseInstallStore.setState({ active: null });
      }
      resolveFinished();
    },
  };
}
