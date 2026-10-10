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

export type MacroLocks = Record<keyof MacroInputs, boolean>;

export function adjustUnlockedMacros(
  macros: MacroInputs,
  targetCalories: number,
  locks: MacroLocks
): { macros: MacroInputs; error: string | null; warning: string | null } {
  const fields = ['protein', 'carbs', 'fat'] as const;
  const factors = { protein: 4, carbs: 4, fat: 9 };
  const energy = Object.fromEntries(
    fields.map((field) => [field, Number(macros[field]) * factors[field]])
  ) as Record<keyof MacroInputs, number>;
  const current = fields.reduce((sum, field) => sum + energy[field], 0);
  const free = fields.filter((field) => !locks[field]);
  const delta = targetCalories - current;
  const invalid =
    'Current settings are invalid: an unlocked macro would become negative. Raise the calorie target or unlock another macro.';
  const mismatch =
    'All macros are locked. Saved macros will not match target calories (macros → kcal differs from target cals).';
  if (!Number.isFinite(targetCalories) || fields.some((field) => !Number.isFinite(energy[field]))) {
    return { macros, error: invalid, warning: null };
  }
  if (!free.length)
    return { macros, error: null, warning: Math.abs(delta) > 0.5 ? mismatch : null };
  const freeEnergy = free.reduce((sum, field) => sum + energy[field], 0);
  const next = { ...macros };
  for (const field of free) {
    const share = freeEnergy > 0 ? energy[field] / freeEnergy : 1 / free.length;
    const adjusted = energy[field] + delta * share;
    if (adjusted < -0.0001) return { macros, error: invalid, warning: null };
    next[field] = String(Math.round((Math.max(0, adjusted) / factors[field]) * 1000) / 1000);
  }
  return { macros: next, error: null, warning: null };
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
];

const EMPTY_MACROS: MacroInputs = { protein: '', carbs: '', fat: '' };

function positiveNumber(value: string): number {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function macroGramsFromSplit(caloriesInput: string, split: MacroSplit): MacroInputs {
  const calories = positiveNumber(caloriesInput);
  if (!calories) return { ...EMPTY_MACROS };
  // Two decimal places keep the summed energy within 0.1 kcal of an integer
  // target for a percentage split that totals 100.
  const grams = (percentage: number, caloriesPerGram: number) =>
    String(Math.round(((calories * percentage) / 100 / caloriesPerGram) * 100) / 100);
  return {
    protein: grams(split.protein, 4),
    carbs: grams(split.carbs, 4),
    fat: grams(split.fat, 9),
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

export function macroGramsToBodyweightInputs(
  macros: MacroInputs,
  bodyWeightInput: string
): MacroInputs | null {
  const bodyWeightKg = positiveNumber(bodyWeightInput);
  if (!bodyWeightKg) return null;
  const perKg = (value: string) => {
    const grams = positiveNumber(value);
    if (!grams) return '';
    return String(Math.round((grams / bodyWeightKg) * 1000) / 1000);
  };
  return {
    protein: perKg(macros.protein),
    carbs: perKg(macros.carbs),
    fat: perKg(macros.fat),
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
  if (!target) return 'grams';
  if (target?.macroProfile === 'none') return 'none';
  if (
    target?.macroApproach === 'grams' ||
    target?.macroApproach === 'percentage' ||
    target?.macroApproach === 'bodyweight' ||
    target?.macroApproach === 'none'
  ) {
    return target.macroApproach;
  }
  return 'percentage';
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
  if (target.macroProfile && target.macroProfile !== 'none') return target.macroProfile;
  if (target.macroProfile === 'none') return 'standard';
  if (
    target.macroTargetMode !== 'percentage' &&
    target.proteinG == null &&
    target.carbsG == null &&
    target.fatG == null
  )
    return 'standard';
  return 'custom';
}

export function macroInputsForTarget(
  target: Target | null,
  caloriesKcalInput: string
): MacroInputs {
  if (!target) return macroGramsFromCalories(caloriesKcalInput, 'standard');
  if (approachForTarget(target) === 'none') return { ...EMPTY_MACROS };
  const profile = profileForTarget(target);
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
  return macroGramsFromCalories(caloriesKcalInput, profile);
}

export function percentageInputsForTarget(target: Target | null): MacroInputs {
  if (target?.proteinPercent != null && target.carbsPercent != null && target.fatPercent != null) {
    return {
      protein: String(target.proteinPercent),
      carbs: String(target.carbsPercent),
      fat: String(target.fatPercent),
    };
  }
  const profile = profileForTarget(target);
  if (profile !== 'custom' && profile !== 'none') {
    const split = MACRO_PROFILE_SPLITS[profile];
    return {
      protein: String(split.protein),
      carbs: String(split.carbs),
      fat: String(split.fat),
    };
  }
  const split = percentagesFromMacroGrams({
    protein: target?.proteinG?.toString() ?? '',
    carbs: target?.carbsG?.toString() ?? '',
    fat: target?.fatG?.toString() ?? '',
  });
  return {
    protein: String(split.protein),
    carbs: String(split.carbs),
    fat: String(split.fat),
  };
}

export function splitFromPercentageInputs(inputs: MacroInputs): MacroSplit {
  return {
    protein: positiveNumber(inputs.protein),
    carbs: positiveNumber(inputs.carbs),
    fat: positiveNumber(inputs.fat),
  };
}

export function isMacroPercentageSplitValid(split: MacroSplit | null): boolean {
  return (
    split !== null &&
    split.protein > 0 &&
    split.carbs > 0 &&
    split.fat > 0 &&
    Math.abs(split.protein + split.carbs + split.fat - 100) < 0.001
  );
}

export function macroSplitForProfile(
  profile: MacroProfile,
  macros: MacroInputs
): MacroSplit | null {
  if (profile === 'none') return null;
  return profile === 'custom' ? percentagesFromMacroGrams(macros) : MACRO_PROFILE_SPLITS[profile];
}
