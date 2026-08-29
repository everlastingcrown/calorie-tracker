import { AppState } from 'react-native';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { useBurnStore } from '@/stores/burnStore';
import { localDateString } from '@/utils/date';

export const BURN_BASELINE_ROLLOVER_CHECK_INTERVAL_MS = 60 * 1000;

export function startBurnBaselineRollover(now: () => Date = () => new Date()): () => void {
  let activeDate = localDateString(now());

  const refreshAfterDayChange = () => {
    const currentDate = localDateString(now());
    if (currentDate === activeDate) return;

    activeDate = currentDate;
    useBurnStore.getState().refreshAfterExternalMutation();
    refreshAndroidCalorieWidget();
  };

  const intervalId = setInterval(refreshAfterDayChange, BURN_BASELINE_ROLLOVER_CHECK_INTERVAL_MS);
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') refreshAfterDayChange();
  });

  return () => {
    clearInterval(intervalId);
    subscription.remove();
  };
}
