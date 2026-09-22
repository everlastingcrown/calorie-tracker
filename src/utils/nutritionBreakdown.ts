import type { DiaryEntry, Food, Target } from '@/types';

export type MacroKey = 'protein' | 'carbs' | 'fat';

export interface MacroTotals {
  protein: number;
  carbs: number;
  fat: number;
}

export interface MacroSummary {
  totals: MacroTotals;
  percentages: MacroTotals;
  knownEntries: number;
  unknownEntries: number;
  unknownCalories: number;
  unknownGrams: number;
}

export interface MacroAverages extends MacroTotals {
  days: number;
}

const EMPTY_TOTALS: MacroTotals = { protein: 0, carbs: 0, fat: 0 };

function roundGram(value: number): number {
  return Math.round(value * 10) / 10;
}

export function hasMacroData(food: Food): boolean {
  if (food.source === 'quick_add') {
    return food.proteinPer100g !== null || food.carbsPer100g !== null || food.fatPer100g !== null;
  }
  return (
    (food.proteinPer100g ?? 0) > 0 || (food.carbsPer100g ?? 0) > 0 || (food.fatPer100g ?? 0) > 0
  );
}

export function getEntryMacroTotals(entry: DiaryEntry, food: Food): MacroTotals | null {
  if (!hasMacroData(food)) return null;
  const scale = entry.quantityG / 100;
  return {
    protein: roundGram((food.proteinPer100g ?? 0) * scale),
    carbs: roundGram((food.carbsPer100g ?? 0) * scale),
    fat: roundGram((food.fatPer100g ?? 0) * scale),
  };
}

export function sumMacroTotals(values: (MacroTotals | null)[]): MacroTotals {
  return values.reduce<MacroTotals>(
    (sum, value) =>
      value === null
        ? sum
        : {
            protein: roundGram(sum.protein + value.protein),
            carbs: roundGram(sum.carbs + value.carbs),
            fat: roundGram(sum.fat + value.fat),
          },
    { ...EMPTY_TOTALS }
  );
}

export function getMacroPercentages(totals: MacroTotals): MacroTotals {
  const proteinCalories = totals.protein * 4;
  const carbsCalories = totals.carbs * 4;
  const fatCalories = totals.fat * 9;
  const totalMacroCalories = proteinCalories + carbsCalories + fatCalories;
  if (totalMacroCalories <= 0) return { ...EMPTY_TOTALS };
  return {
    protein: Math.round((proteinCalories / totalMacroCalories) * 100),
    carbs: Math.round((carbsCalories / totalMacroCalories) * 100),
    fat: Math.max(
      0,
      100 -
        Math.round((proteinCalories / totalMacroCalories) * 100) -
        Math.round((carbsCalories / totalMacroCalories) * 100)
    ),
  };
}

export function getMacroSummary(values: (MacroTotals | null)[]): MacroSummary {
  const knownEntries = values.filter((value) => value !== null).length;
  const totals = sumMacroTotals(values);
  return {
    totals,
    percentages: getMacroPercentages(totals),
    knownEntries,
    unknownEntries: values.length - knownEntries,
    unknownCalories: 0,
    unknownGrams: 0,
  };
}

export function getMacroSummaryForEntries(
  entries: { totalCalories: number; macros: MacroTotals | null; quantityG?: number }[]
): MacroSummary {
  const knownEntries = entries.filter((entry) => entry.macros !== null).length;
  const totals = sumMacroTotals(entries.map((entry) => entry.macros));
  const unknownEntries = entries.filter((entry) => entry.macros === null);
  return {
    totals,
    percentages: getMacroPercentages(totals),
    knownEntries,
    unknownEntries: entries.length - knownEntries,
    unknownCalories: unknownEntries.reduce(
      (sum, entry) => sum + Math.max(0, entry.totalCalories),
      0
    ),
    unknownGrams: roundGram(
      unknownEntries.reduce((sum, entry) => sum + Math.max(0, entry.quantityG ?? 0), 0)
    ),
  };
}

export function getWeeklyMacroAverages(
  entries: DiaryEntry[],
  foodsById: Map<string, Food>,
  days: number
): MacroAverages {
  const totals = sumMacroTotals(
    entries.map((entry) => {
      const food = foodsById.get(entry.foodId);
      return food ? getEntryMacroTotals(entry, food) : null;
    })
  );
  const divisor = Math.max(days, 1);
  return {
    protein: roundGram(totals.protein / divisor),
    carbs: roundGram(totals.carbs / divisor),
    fat: roundGram(totals.fat / divisor),
    days: divisor,
  };
}

export function getMacroTargetPercentages(target: Target | null): MacroTotals | null {
  if (target?.macroTargetMode === 'percentage') {
    if (!target.proteinPercent || !target.carbsPercent || !target.fatPercent) return null;
    return {
      protein: target.proteinPercent,
      carbs: target.carbsPercent,
      fat: target.fatPercent,
    };
  }
  if (!target?.proteinG || !target.carbsG || !target.fatG) return null;
  return getMacroPercentages({
    protein: target.proteinG,
    carbs: target.carbsG,
    fat: target.fatG,
  });
}

export function getComparableMacroTotals(
  summary: MacroSummary,
  target: Target | null
): MacroTotals {
  if (!target || (target.macroTargetMode ?? 'grams') !== 'grams' || summary.unknownCalories <= 0) {
    return summary.totals;
  }

  const unknownCaloriesPerMacro = summary.unknownCalories / 3;
  return {
    protein: roundGram(summary.totals.protein + unknownCaloriesPerMacro / 4),
    carbs: roundGram(summary.totals.carbs + unknownCaloriesPerMacro / 4),
    fat: roundGram(summary.totals.fat + unknownCaloriesPerMacro / 9),
  };
}
