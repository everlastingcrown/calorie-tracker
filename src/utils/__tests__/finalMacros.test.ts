import type { Target } from '@/types';
import { finalMacroGrams, finalTargetCalories } from '../finalMacros';

const entered: Target = {
  id: 'one',
  calories: 2000,
  baseCalories: 2000,
  activityLevel: 'none',
  weightGoal: 'maintain',
  proteinG: 100,
  carbsG: 200,
  fatG: 80,
  effectiveFrom: '2026-01-01',
};

describe('final target adjustments', () => {
  it('leaves entered grams unchanged with no activity or goal', () => {
    expect(finalTargetCalories(2000, 'none', 'maintain', null)).toEqual({
      calories: 2000,
      goalAdjustmentCalories: 0,
    });
    expect(finalMacroGrams(entered)).toEqual({ protein: 100, carbs: 200, fat: 80 });
  });

  it('applies activity before goal and scales only the final macro view', () => {
    const adjusted = finalTargetCalories(2000, 'active', 'lose', 0.25);
    expect(adjusted).toEqual({ calories: 3175, goalAdjustmentCalories: -275 });
    expect(finalMacroGrams({ ...entered, calories: adjusted.calories })).toEqual({
      protein: 158.8,
      carbs: 317.5,
      fat: 127,
    });
    expect(entered.proteinG).toBe(100);
  });

  it('keeps saved bodyweight grams fixed because they already include adjustments', () => {
    expect(
      finalMacroGrams({ ...entered, macroApproach: 'bodyweight', calories: 2600, carbsG: 350 })
    ).toEqual({ protein: 100, carbs: 350, fat: 80 });
  });

  it('keeps None unchanged and increases entered targets at every activity level', () => {
    const levels = ['none', 'light', 'moderate', 'active', 'very_active'] as const;
    const calories = levels.map(
      (level) => finalTargetCalories(2000, level, 'maintain', null).calories
    );

    expect(calories).toEqual([2000, 2750, 3100, 3450, 3800]);
    calories.slice(1).forEach((value, index) => expect(value).toBeGreaterThan(calories[index]));
  });
});
