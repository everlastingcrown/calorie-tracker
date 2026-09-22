import {
  getEntryMacroTotals,
  getComparableMacroTotals,
  getMacroPercentages,
  getMacroSummary,
  getMacroSummaryForEntries,
  getMacroTargetPercentages,
  getWeeklyMacroAverages,
  hasMacroData,
} from '@/utils/nutritionBreakdown';
import type { DiaryEntry, Food, Target } from '@/types';

function food(overrides: Partial<Food> = {}): Food {
  return {
    id: 'food-1',
    name: 'Greek yogurt',
    caloriesPer100g: 100,
    proteinPer100g: 10,
    carbsPer100g: 5,
    fatPer100g: 2,
    servingSizeG: null,
    barcode: null,
    source: 'user',
    createdAt: '2026-05-18T00:00:00.000Z',
    ...overrides,
  };
}

function entry(overrides: Partial<DiaryEntry> = {}): DiaryEntry {
  return {
    id: 'entry-1',
    foodId: 'food-1',
    date: '2026-05-18',
    mealType: 'breakfast',
    quantityG: 150,
    createdAt: '2026-05-18T00:00:00.000Z',
    ...overrides,
  };
}

describe('nutritionBreakdown', () => {
  it('calculates macro grams from food per-100g values and entry quantity', () => {
    expect(getEntryMacroTotals(entry(), food())).toEqual({
      protein: 15,
      carbs: 7.5,
      fat: 3,
    });
  });

  it('treats quick-add with null macros and all-zero regular foods as unknown', () => {
    expect(
      hasMacroData(
        food({
          source: 'quick_add',
          proteinPer100g: null,
          carbsPer100g: null,
          fatPer100g: null,
        })
      )
    ).toBe(false);
    expect(hasMacroData(food({ proteinPer100g: 0, carbsPer100g: 0, fatPer100g: 0 }))).toBe(false);
    expect(
      getEntryMacroTotals(
        entry(),
        food({
          source: 'quick_add',
          proteinPer100g: null,
          carbsPer100g: null,
          fatPer100g: null,
        })
      )
    ).toBeNull();
  });

  it('counts supplied quick-add macros while treating blank fields as zero', () => {
    expect(
      getEntryMacroTotals(
        entry({ quantityG: 100 }),
        food({
          source: 'quick_add',
          proteinPer100g: 12.5,
          carbsPer100g: null,
          fatPer100g: 4,
        })
      )
    ).toEqual({ protein: 12.5, carbs: 0, fat: 4 });
  });

  it('keeps zero-valued macros when at least one macro is known', () => {
    expect(getEntryMacroTotals(entry({ quantityG: 100 }), food({ carbsPer100g: 0 }))).toEqual({
      protein: 10,
      carbs: 0,
      fat: 2,
    });
  });

  it('summarises known totals, calorie percentages, and unknown entry count', () => {
    const summary = getMacroSummary([
      { protein: 30, carbs: 40, fat: 10 },
      null,
      { protein: 10, carbs: 0, fat: 0 },
    ]);

    expect(summary.totals).toEqual({ protein: 40, carbs: 40, fat: 10 });
    expect(summary.percentages).toEqual({ protein: 39, carbs: 39, fat: 22 });
    expect(summary.knownEntries).toBe(2);
    expect(summary.unknownEntries).toBe(1);
    expect(summary.unknownCalories).toBe(0);
    expect(summary.unknownGrams).toBe(0);
  });

  it('tracks unknown calories and grams without adding them to visible macro totals', () => {
    const summary = getMacroSummaryForEntries([
      { totalCalories: 400, macros: { protein: 30, carbs: 40, fat: 10 } },
      { totalCalories: 300, quantityG: 125.25, macros: null },
    ]);

    expect(summary.totals).toEqual({ protein: 30, carbs: 40, fat: 10 });
    expect(summary.unknownCalories).toBe(300);
    expect(summary.unknownGrams).toBe(125.3);
  });

  it('calculates seven-day macro averages from entries with known food data', () => {
    const foodsById = new Map([
      ['food-1', food()],
      ['food-2', food({ id: 'food-2', proteinPer100g: 0, carbsPer100g: 20, fatPer100g: 0 })],
    ]);

    expect(
      getWeeklyMacroAverages(
        [entry({ foodId: 'food-1', quantityG: 100 }), entry({ foodId: 'food-2', quantityG: 50 })],
        foodsById,
        7
      )
    ).toEqual({ protein: 1.4, carbs: 2.1, fat: 0.3, days: 7 });
  });

  it('returns optional macro target percentages when all targets are set', () => {
    const target: Target = {
      id: 'target-1',
      calories: 2000,
      proteinG: 150,
      carbsG: 200,
      fatG: 67,
      effectiveFrom: '2026-05-18',
    };

    expect(getMacroTargetPercentages(target)).toEqual({ protein: 30, carbs: 40, fat: 30 });
    expect(getMacroTargetPercentages({ ...target, fatG: null })).toBeNull();
    expect(
      getMacroTargetPercentages({
        ...target,
        macroTargetMode: 'percentage',
        proteinG: null,
        carbsG: null,
        fatG: null,
        proteinPercent: 25,
        carbsPercent: 50,
        fatPercent: 25,
      })
    ).toEqual({ protein: 25, carbs: 50, fat: 25 });
  });

  it('splits unknown calories evenly across macros for gram target comparison only', () => {
    const summary = getMacroSummaryForEntries([
      { totalCalories: 400, macros: { protein: 30, carbs: 40, fat: 10 } },
      { totalCalories: 300, macros: null },
    ]);
    const gramTarget: Target = {
      id: 'target-1',
      calories: 2000,
      macroTargetMode: 'grams',
      proteinG: 150,
      carbsG: 200,
      fatG: 67,
      effectiveFrom: '2026-05-18',
    };

    expect(getComparableMacroTotals(summary, gramTarget)).toEqual({
      protein: 55,
      carbs: 65,
      fat: 21.1,
    });
    expect(
      getComparableMacroTotals(summary, { ...gramTarget, macroTargetMode: 'percentage' })
    ).toEqual(summary.totals);
  });
});
