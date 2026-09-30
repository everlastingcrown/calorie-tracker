import { macroAdjustmentSteps } from '../macroAdjustmentSteps';

const baseMacros = { protein: '100', carbs: '200', fat: '80' };
const locks = { protein: true, carbs: false, fat: true };

describe('macro adjustment steps', () => {
  it.each(['protein', 'carbs', 'fat'] as const)(
    'shows the activity and weekly goal contribution for %s in grams mode',
    (field) => {
      const base = Number(baseMacros[field]);
      const steps = macroAdjustmentSteps({
        field,
        approach: 'grams',
        baseMacros,
        finalGrams: Math.round(((base * 3250) / 2000) * 10) / 10,
        locks,
        baseCalories: 2000,
        finalCalories: 3250,
        activity: 'active',
      });
      expect(steps.map((step) => step.label)).toEqual([
        'Base',
        'Activity level (×1.725; +1450 kcal)',
        'Weekly goal (-200 kcal)',
      ]);
      expect(steps[0].grams + steps[1].change + steps[2].change).toBeCloseTo(steps[2].grams);
    }
  );

  it('keeps a locked bodyweight macro fixed and assigns changes to an unlocked macro', () => {
    const input = {
      approach: 'bodyweight' as const,
      baseMacros,
      locks,
      baseCalories: 1920,
      finalCalories: 2600,
      activity: 'none' as const,
    };
    const protein = macroAdjustmentSteps({ ...input, field: 'protein', finalGrams: 100 });
    expect(protein.map((step) => step.change)).toEqual([0, 0, 0]);
    const carbs = macroAdjustmentSteps({ ...input, field: 'carbs', finalGrams: 370 });
    expect(carbs[2].change).toBe(170);
  });
});
