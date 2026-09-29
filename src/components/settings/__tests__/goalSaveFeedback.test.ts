import type { Target } from '@/types';
import { changedGoalFields, formatGoalSaveFeedback, hasPendingGoalChanges } from '../settingsUtils';

function target(overrides: Partial<Target> = {}): Target {
  return {
    id: 'target',
    calories: 2000,
    macroTargetMode: 'grams',
    macroApproach: 'grams',
    macroProfile: 'custom',
    proteinG: 150,
    carbsG: 200,
    fatG: 65,
    effectiveFrom: '2026-09-15',
    ...overrides,
  };
}

describe('goal save feedback', () => {
  it('names a single changed field', () => {
    const current = target();
    const next = target({ proteinG: 160 });

    expect(formatGoalSaveFeedback(changedGoalFields(current, next), 'en')).toBe('Protein updated');
  });

  it('lists every changed field in one localized message', () => {
    const current = target();
    const next = target({ calories: 2100, proteinG: 160, fatG: 70 });

    expect(formatGoalSaveFeedback(changedGoalFields(current, next), 'en')).toBe(
      'Calories, protein, and fat updated'
    );
  });

  it('compares the macro fields used by the selected mode', () => {
    const current = target();
    const next = target({
      macroTargetMode: 'percentage',
      proteinG: null,
      carbsG: null,
      fatG: null,
      proteinPercent: 30,
      carbsPercent: 40,
      fatPercent: 30,
    });

    expect(changedGoalFields(current, next)).toEqual(['protein', 'carbs', 'fat']);
  });

  it('reports when saving without changes', () => {
    expect(formatGoalSaveFeedback(changedGoalFields(target(), target()), 'en')).toBe(
      'No goal settings changed'
    );
  });
});

describe('pending goal changes', () => {
  it('ignores generated and derived target fields', () => {
    expect(
      hasPendingGoalChanges(
        target(),
        target({ id: 'next', effectiveFrom: '2026-09-24', maintenanceCalories: 2300 })
      )
    ).toBe(false);
  });

  it('tracks edits and reverts in the active macro approach', () => {
    const saved = target();
    expect(hasPendingGoalChanges(saved, target({ calories: 2100 }))).toBe(true);
    expect(hasPendingGoalChanges(saved, target({ proteinG: 160 }))).toBe(true);
    expect(hasPendingGoalChanges(saved, target())).toBe(false);
    expect(hasPendingGoalChanges(saved, target({ macroApproach: 'none' }))).toBe(true);
  });

  it('tracks percentage and bodyweight inputs', () => {
    const percentage = target({
      macroApproach: 'percentage',
      macroTargetMode: 'percentage',
      macroProfile: 'custom',
      proteinPercent: 30,
      carbsPercent: 40,
      fatPercent: 30,
    });
    expect(hasPendingGoalChanges(percentage, target({ ...percentage }))).toBe(false);
    expect(hasPendingGoalChanges(percentage, target({ ...percentage, proteinPercent: 35 }))).toBe(
      true
    );

    const bodyweight = target({
      macroApproach: 'bodyweight',
      macroProfile: 'custom',
      bodyWeightKg: 80,
      proteinGPerKg: 2,
      carbsGPerKg: 3,
      fatGPerKg: 1,
    });
    expect(hasPendingGoalChanges(bodyweight, target({ ...bodyweight }))).toBe(false);
    expect(hasPendingGoalChanges(bodyweight, target({ ...bodyweight, bodyWeightKg: 81 }))).toBe(
      true
    );
    expect(hasPendingGoalChanges(bodyweight, target({ ...bodyweight, fatGPerKg: 1.2 }))).toBe(true);
    expect(hasPendingGoalChanges(bodyweight, target({ ...bodyweight, carbsG: 250 }))).toBe(true);
  });
});
