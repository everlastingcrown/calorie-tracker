import { Alert } from 'react-native';
import type { BackupSerializer } from '@/services/backup/BackupSerializer';
import type {
  ImportMode,
  FoodRestorePolicy,
  MissingFoodSource,
} from '@/services/import/ImportService';
import type { useSettingsNavigation } from '@/hooks/useSettingsNavigation';
import { refreshStoresAfterRestore } from '@/stores/refreshAfterRestore';
import { showMissingFoodSourcesPrompt } from './foodRestoreReview';

export function executeImport(
  service: BackupSerializer,
  rawData: ReturnType<typeof service.deserialize>,
  mode: ImportMode,
  onStart: () => void,
  onDone: () => void,
  openSettings: ReturnType<typeof useSettingsNavigation>,
  foodPolicy: FoodRestorePolicy = 'abort'
): void {
  onStart();
  try {
    const result = service.restore(rawData, mode, foodPolicy);
    refreshStoresAfterRestore();
    Alert.alert(
      mode === 'merge' ? 'Merge complete' : 'Import complete',
      `Imported: ${result.foodsImported} food${result.foodsImported !== 1 ? 's' : ''}, ${result.diaryEntriesImported} diary entr${result.diaryEntriesImported !== 1 ? 'ies' : 'y'}, ${result.burnEntriesImported} burn entr${result.burnEntriesImported !== 1 ? 'ies' : 'y'}, ${result.mealCombosImported} meal combo${result.mealCombosImported !== 1 ? 's' : ''}.` +
        (mode === 'merge'
          ? ` All merge changes were saved. Skipped ${result.duplicateIdsSkipped ?? 0} existing record IDs.`
          : '')
    );
  } catch (err) {
    if ((err as { name?: string })?.name === 'MissingFoodSourcesError') {
      showMissingFoodSourcesPrompt(
        (err as { missingSources?: MissingFoodSource[] }).missingSources ?? [],
        openSettings,
        (policy) => executeImport(service, rawData, mode, onStart, onDone, openSettings, policy)
      );
      return;
    }
    Alert.alert(
      'Import failed',
      err instanceof Error ? err.message : 'An error occurred during import.'
    );
  } finally {
    onDone();
  }
}
