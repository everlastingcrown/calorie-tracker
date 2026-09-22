import type { MacroApproach, MacroProfile, Target } from '@/types';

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

export interface BodyweightMacroPreset {
  protein: number;
  carbs: number;
  fat: number;
  fixedCarbsG?: number;
}

export const MACRO_PROFILE_SPLITS = {
  standard: { protein: 30, carbs: 40, fat: 30 },
  high_protein: { protein: 40, carbs: 30, fat: 30 },
  high_carb: { protein: 20, carbs: 50, fat: 30 },
  keto: { protein: 25, carbs: 10, fat: 65 },
  low_carb: { protein: 35, carbs: 20, fat: 45 },
  low_fat: { protein: 25, carbs: 60, fat: 15 },
} as const satisfies Record<Exclude<MacroProfile, 'custom' | 'none'>, MacroSplit>;

export const BODYWEIGHT_MACRO_PRESETS = {
  standard: { protein: 2.25, carbs: 3, fat: 1 },
  high_protein: { protein: 2.5, carbs: 3, fat: 0.9 },
  high_carb: { protein: 1.7, carbs: 6.5, fat: 0.9 },
  keto: { protein: 1.6, carbs: 0, fat: 1.9, fixedCarbsG: 35 },
  low_carb: { protein: 2, carbs: 1.5, fat: 1.4 },
  low_fat: { protein: 2, carbs: 5, fat: 0.65 },
} as const satisfies Record<Exclude<MacroProfile, 'custom' | 'none'>, BodyweightMacroPreset>;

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

function roundedMacro(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, '');
}

export function bodyweightInputsForProfile(profile: MacroProfile): MacroInputs {
  if (profile === 'none' || profile === 'custom') return { ...EMPTY_MACROS };
  const preset = BODYWEIGHT_MACRO_PRESETS[profile];
  return {
    protein: String(preset.protein),
    carbs: 'fixedCarbsG' in preset ? String(preset.fixedCarbsG) : String(preset.carbs),
    fat: String(preset.fat),
  };
}

export function macroGramsFromBodyweight(
  bodyWeightInput: string,
  profile: MacroProfile,
  inputs = bodyweightInputsForProfile(profile)
): MacroInputs {
  if (profile === 'none') return { ...EMPTY_MACROS };
  const bodyWeightKg = positiveNumber(bodyWeightInput);
  if (!bodyWeightKg) return { ...EMPTY_MACROS };
  const preset: BodyweightMacroPreset | null =
    profile === 'custom' ? null : BODYWEIGHT_MACRO_PRESETS[profile];
  const fixedCarbsG = preset?.fixedCarbsG ?? null;
  return {
    protein: roundedMacro(bodyWeightKg * positiveNumber(inputs.protein)),
    carbs: roundedMacro(fixedCarbsG ?? bodyWeightKg * positiveNumber(inputs.carbs)),
    fat: roundedMacro(bodyWeightKg * positiveNumber(inputs.fat)),
  };
}

export function bodyweightInputsForTarget(target: Target | null): MacroInputs {
  if (!target) return bodyweightInputsForProfile('standard');
  const profile = profileForTarget(target);
  if (profile !== 'custom') return bodyweightInputsForProfile(profile);
  if (target.proteinGPerKg != null || target.carbsGPerKg != null || target.fatGPerKg != null) {
    return {
      protein: target.proteinGPerKg?.toString() ?? '',
      carbs: target.carbsGPerKg?.toString() ?? '',
      fat: target.fatGPerKg?.toString() ?? '',
    };
  }
  if (!target.bodyWeightKg) return { ...EMPTY_MACROS };
  return {
    protein: target.proteinG ? roundedMacro(target.proteinG / target.bodyWeightKg) : '',
    carbs: target.carbsG ? roundedMacro(target.carbsG / target.bodyWeightKg) : '',
    fat: target.fatG ? roundedMacro(target.fatG / target.bodyWeightKg) : '',
  };
}

export function approachForTarget(target: Target | null): MacroApproach {
  return target?.macroApproach === 'bodyweight' ? 'bodyweight' : 'percentage';
}

export function caloriesFromMacroGrams(macros: MacroInputs): string {
  // Protein and carbohydrate contribute 4 kcal/g; fat contributes 9 kcal/g.
  // Bodyweight mode first rounds its displayed gram totals to at most one decimal place,
  // then this function rounds their combined energy to the nearest whole kcal.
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
