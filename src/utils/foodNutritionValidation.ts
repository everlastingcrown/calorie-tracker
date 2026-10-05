import type { Food } from '@/types';

/** Blank optional macros use the caller's default; nonblank input must be a complete decimal number. */
export function parseMacroInput(
  value: string,
  blankValue: number | null = 0
): number | null | undefined {
  const trimmed = value.trim();
  if (!trimmed) return blankValue;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

export function validateFoodNutrition(food: Food): void {
  for (const field of [
    'caloriesPer100g',
    'proteinPer100g',
    'carbsPer100g',
    'fatPer100g',
  ] as const) {
    const value = food[field];
    if (field !== 'caloriesPer100g' && value === null && food.source === 'quick_add') continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new Error(`${field} must be a finite, non-negative number.`);
    }
  }
}
