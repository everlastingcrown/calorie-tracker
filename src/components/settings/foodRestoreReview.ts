import { Alert } from 'react-native';
import type { MissingFoodSource, FoodRestorePolicy } from '@/services/import/ImportService';
import type { useSettingsNavigation } from '@/hooks/useSettingsNavigation';

export function showMissingFoodSourcesPrompt(
  sources: MissingFoodSource[],
  openSettings: ReturnType<typeof useSettingsNavigation>,
  retry?: (policy: FoodRestorePolicy) => void,
  abort?: () => void
): void {
  if (sources.length === 0) return;
  const details = sources
    .flatMap(
      (source) =>
        source.foodIssues?.map((issue) => `${issue.foodName} (${issue.foodId}): ${issue.reason}`) ??
        source.missingFoodIds.map((id) => `${id}: missing (${source.databaseName})`)
    )
    .join('\n');
  const actions: Array<{
    text: string;
    style?: 'default' | 'cancel' | 'destructive';
    onPress?: () => void;
  }> = [{ text: 'Abort restore', style: 'cancel', onPress: abort }];
  if (retry) {
    actions.push({ text: 'Skip affected foods', onPress: () => retry('skip') });
    if (sources.every((source) => source.foodIssues?.every((issue) => !issue.missing))) {
      actions.push({
        text: 'Use installed nutrition',
        style: 'destructive',
        onPress: () => retry('use_installed'),
      });
    }
  } else {
    actions.push({
      text: 'Review data sources',
      onPress: () => openSettings('/settings/data-sources'),
    });
  }
  Alert.alert(
    'Review backup foods',
    `These foods are missing or differ from the backup:\n${details}\n\nLocal data has not changed. Skipping excludes affected diary and saved-meal items. Using installed nutrition may change historical totals.`,
    actions,
    { cancelable: false }
  );
}

export function reviewFoodReferences(sources: MissingFoodSource[]): Promise<FoodRestorePolicy> {
  if (!sources.length) return Promise.resolve('abort');
  return new Promise((resolve) => {
    showMissingFoodSourcesPrompt(
      sources,
      () => undefined,
      resolve,
      () => resolve('abort')
    );
  });
}
