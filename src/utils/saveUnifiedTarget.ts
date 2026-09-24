import { Platform } from 'react-native';
import { getDatabase } from '@/db/database';
import type { Target } from '@/types';
import type { CalorieTargetCalculatorDraft } from '@/utils/calorieTargetCalculatorDraft';
import { useTargetsStore } from '@/stores/targetsStore';
import { useUserProfileStore } from '@/stores/userProfileStore';
import { useCalorieTargetCalculatorStore } from '@/stores/calorieTargetCalculatorStore';
import type { UserProfile } from '@/types';

/** Commit the complete target surface before announcing a successful Save. */
export function saveUnifiedTarget(
  target: Target,
  draft: CalorieTargetCalculatorDraft,
  bodyWeightKg: number | null,
  measurementSystem: UserProfile['preferredUnits']
): void {
  const save = () => {
    if (bodyWeightKg != null) {
      useUserProfileStore.getState().setBodyWeightKg(bodyWeightKg, measurementSystem);
    }
    useCalorieTargetCalculatorStore.getState().saveDraftNow(draft);
    useTargetsStore.getState().saveTarget(target);
  };
  if (Platform.OS === 'web') save();
  else getDatabase().withTransactionSync(save);
}
