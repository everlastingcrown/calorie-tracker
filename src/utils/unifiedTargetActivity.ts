import { ACTIVITY_MULTIPLIERS, type TargetCalculatorActivity } from '@/utils/calorieTargets';

/** Rebase a displayed daily target when only the activity choice changes. */
export function rebaseTargetForActivity(
  calories: number,
  previous: TargetCalculatorActivity,
  next: TargetCalculatorActivity
): number {
  return Math.round((calories * ACTIVITY_MULTIPLIERS[next]) / ACTIVITY_MULTIPLIERS[previous]);
}
