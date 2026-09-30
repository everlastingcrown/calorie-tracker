import type { MacroApproach } from '@/types';
import { ACTIVITY_MULTIPLIERS, type TargetCalculatorActivity } from './calorieTargets';
import { adjustUnlockedMacros, type MacroInputs, type MacroLocks } from './macroProfiles';

type Macro = keyof MacroInputs;

export interface MacroAdjustmentStep {
  label: string;
  grams: number;
  change: number;
}

export function macroAdjustmentSteps({
  field,
  approach,
  baseMacros,
  finalGrams,
  locks,
  baseCalories,
  finalCalories,
  activity,
}: {
  field: Macro;
  approach: MacroApproach;
  baseMacros: MacroInputs;
  finalGrams: number;
  locks: MacroLocks;
  baseCalories: number;
  finalCalories: number;
  activity: TargetCalculatorActivity;
}): MacroAdjustmentStep[] {
  const base = Number(baseMacros[field]);
  const multiplier = ACTIVITY_MULTIPLIERS[activity];
  const activeCalories = Math.round(baseCalories * multiplier);
  const active =
    approach === 'bodyweight'
      ? Number(adjustUnlockedMacros(baseMacros, activeCalories, locks).macros[field])
      : Math.round(((base * activeCalories) / baseCalories) * 10) / 10;
  const activityGrams = Number.isFinite(active) ? active : base;
  const steps: MacroAdjustmentStep[] = [
    { label: 'Base', grams: base, change: 0 },
    {
      label: `Activity level (×${multiplier}; ${activeCalories - baseCalories >= 0 ? '+' : ''}${activeCalories - baseCalories} kcal)`,
      grams: activityGrams,
      change: activityGrams - base,
    },
    {
      label: `Weekly goal (${finalCalories - activeCalories >= 0 ? '+' : ''}${finalCalories - activeCalories} kcal)`,
      grams: finalGrams,
      change: finalGrams - activityGrams,
    },
  ];
  return steps;
}
