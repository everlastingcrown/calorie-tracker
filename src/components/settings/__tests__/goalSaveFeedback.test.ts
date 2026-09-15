import type { Target } from '@/types';
import { changedGoalFields, formatGoalSaveFeedback } from '../settingsUtils';

function target(overrides: Partial<Target> = {}): Target {
  return {
    id: 'target',
    calories: 2000,
    macroTargetMode: 'grams',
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
