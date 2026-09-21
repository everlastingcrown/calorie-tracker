import type { MacroProfile, Target } from '@/types';

export interface MacroSplit {
  protein: number;
  carbs: number;
  fat: number;
}

export interface MacroInputs {
  protein: string;
  carbs: string;
  fat: string;
}

export const MACRO_PROFILE_SPLITS = {
  standard: { protein: 30, carbs: 40, fat: 30 },
  high_protein: { protein: 40, carbs: 30, fat: 30 },
  high_carb: { protein: 20, carbs: 50, fat: 30 },
  keto: { protein: 25, carbs: 10, fat: 65 },
  low_carb: { protein: 35, carbs: 20, fat: 45 },
  low_fat: { protein: 25, carbs: 60, fat: 15 },
} as const satisfies Record<Exclude<MacroProfile, 'custom' | 'none'>, MacroSplit>;

export const MACRO_PROFILE_OPTIONS: { value: MacroProfile; label: string }[] = [
  { value: 'standard', label: 'Standard' },
  { value: 'high_carb', label: 'High carb' },
  { value: 'high_protein', label: 'High protein' },
  { value: 'low_carb', label: 'Low carb' },
  { value: 'low_fat', label: 'Low fat' },
  { value: 'keto', label: 'Keto' },
  { value: 'custom', label: 'Custom' },
  { value: 'none', label: 'None' },
];

const EMPTY_MACROS: MacroInputs = { protein: '', carbs: '', fat: '' };

function positiveNumber(value: string): number {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function macroGramsFromSplit(caloriesInput: string, split: MacroSplit): MacroInputs {
  const calories = positiveNumber(caloriesInput);
  if (!calories) return { ...EMPTY_MACROS };
  return {
    protein: String(Math.round((calories * split.protein) / 100 / 4)),
    carbs: String(Math.round((calories * split.carbs) / 100 / 4)),
    fat: String(Math.round((calories * split.fat) / 100 / 9)),
  };
}

export function macroGramsFromCalories(caloriesInput: string, profile: MacroProfile): MacroInputs {
  if (profile === 'none' || profile === 'custom') return { ...EMPTY_MACROS };
  return macroGramsFromSplit(caloriesInput, MACRO_PROFILE_SPLITS[profile]);
}

export function caloriesFromMacroGrams(macros: MacroInputs): string {
  const calories =
    positiveNumber(macros.protein) * 4 +
    positiveNumber(macros.carbs) * 4 +
    positiveNumber(macros.fat) * 9;
  return calories > 0 ? String(Math.round(calories)) : '';
}

export function percentagesFromMacroGrams(macros: MacroInputs): MacroSplit {
  const proteinCalories = positiveNumber(macros.protein) * 4;
  const carbsCalories = positiveNumber(macros.carbs) * 4;
  const fatCalories = positiveNumber(macros.fat) * 9;
  const total = proteinCalories + carbsCalories + fatCalories;
  if (!total) return { protein: 0, carbs: 0, fat: 0 };
  const protein = Math.round((proteinCalories / total) * 100);
  const carbs = Math.round((carbsCalories / total) * 100);
  return { protein, carbs, fat: 100 - protein - carbs };
}

export function profileForTarget(target: Target | null): MacroProfile {
  if (!target) return 'standard';
  if (target.macroProfile) return target.macroProfile;
  if (
    target.macroTargetMode !== 'percentage' &&
    target.proteinG == null &&
    target.carbsG == null &&
    target.fatG == null
  )
    return 'standard';
  return 'custom';
}

export function macroInputsForTarget(target: Target | null, caloriesInput: string): MacroInputs {
  if (!target) return macroGramsFromCalories(caloriesInput, 'standard');
  const profile = profileForTarget(target);
  if (profile === 'none') return { ...EMPTY_MACROS };
  if (target.proteinG != null || target.carbsG != null || target.fatG != null) {
    return {
      protein: target.proteinG?.toString() ?? '',
      carbs: target.carbsG?.toString() ?? '',
      fat: target.fatG?.toString() ?? '',
    };
  }
  if (target.proteinPercent != null && target.carbsPercent != null && target.fatPercent != null) {
    return macroGramsFromSplit(String(target.calories), {
      protein: target.proteinPercent,
      carbs: target.carbsPercent,
      fat: target.fatPercent,
    });
  }
  return macroGramsFromCalories(caloriesInput, profile);
}

export function macroSplitForProfile(
  profile: MacroProfile,
  macros: MacroInputs
): MacroSplit | null {
  if (profile === 'none') return null;
  return profile === 'custom' ? percentagesFromMacroGrams(macros) : MACRO_PROFILE_SPLITS[profile];
}
