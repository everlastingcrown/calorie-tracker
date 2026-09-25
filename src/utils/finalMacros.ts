import type { Target } from '@/types';
import {
  ACTIVITY_MULTIPLIERS,
  type TargetCalculatorActivity,
  type TargetCalculatorGoal,
} from './calorieTargets';

const BASE_ACTIVITY = ACTIVITY_MULTIPLIERS.moderate;

/** Apply settings after the calorie source has been chosen. */
export function finalTargetCalories(
  baseCalories: number,
  activity: TargetCalculatorActivity,
  goal: TargetCalculatorGoal,
  weeklyRateKg: number | null
): { calories: number; goalAdjustmentCalories: number } {
  const activeCalories = Math.round(
    baseCalories * (activity === 'none' ? 1 : ACTIVITY_MULTIPLIERS[activity] / BASE_ACTIVITY)
  );
  const requested = weeklyRateKg && weeklyRateKg > 0 ? Math.round((weeklyRateKg * 7700) / 7) : 0;
  const goalAdjustmentCalories =
    goal === 'lose' ? -Math.min(requested, 1000) : goal === 'gain' ? Math.min(requested, 500) : 0;
  return { calories: activeCalories + goalAdjustmentCalories, goalAdjustmentCalories };
}

/** The saved gram inputs remain the source of truth; final grams are a derived view. */
export function finalMacroGrams(target: Target | null) {
  const scale =
    target?.baseCalories && target.baseCalories > 0 ? target.calories / target.baseCalories : 1;
  const adjust = (grams: number | null | undefined) =>
    grams == null ? null : Math.round(grams * scale * 10) / 10;
  return {
    protein: adjust(target?.proteinG),
    carbs: adjust(target?.carbsG),
    fat: adjust(target?.fatG),
  };
}
