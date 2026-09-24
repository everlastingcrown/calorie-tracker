import { useState } from 'react';
import type { MacroApproach, MacroProfile, Target } from '@/types';
import {
  approachForTarget,
  bodyweightInputsForProfile,
  bodyweightInputsForTarget,
  caloriesFromMacroGrams,
  macroGramsFromCalories,
  macroGramsFromBodyweight,
  macroGramsToBodyweightInputs,
  macroGramsFromSplit,
  macroInputsForTarget,
  MACRO_PROFILE_SPLITS,
  percentageInputsForTarget,
  percentagesFromMacroGrams,
  profileForTarget,
  splitFromPercentageInputs,
  type MacroInputs,
} from '@/utils/macroProfiles';

function hasMacroInputs(inputs: MacroInputs): boolean {
  return Object.values(inputs).some((value) => value.trim() !== '');
}

export function useMacroTargetEditor(
  initialCalories: string,
  initialTarget: Target | null = null,
  toKcalInput: (value: string) => string = (value) => value,
  fromKcalInput: (value: string) => string = (value) => value,
  onCaloriesChange?: (value: string) => void,
  initialBodyWeightKg?: number | null,
  onBodyWeightChange?: (value: string) => void,
  derivedCalorieMultiplier = 1
) {
  const initialProfile = profileForTarget(initialTarget);
  const initialApproach = approachForTarget(initialTarget);
  const initialMacros = initialTarget
    ? macroInputsForTarget(initialTarget, initialCalories)
    : macroGramsFromCalories(toKcalInput(initialCalories), 'standard');
  const resolvedInitialCalories =
    initialApproach === 'bodyweight' && initialProfile !== 'none'
      ? fromKcalInput(caloriesFromMacroGrams(initialMacros))
      : initialCalories;
  const [calories, setCaloriesState] = useState(resolvedInitialCalories);
  const [manualCaloriesPending, setManualCaloriesPending] = useState(false);
  const [profile, setProfileState] = useState<MacroProfile>(() => profileForTarget(initialTarget));
  const [approach, setApproachState] = useState<MacroApproach>(() =>
    approachForTarget(initialTarget)
  );
  const [bodyWeight, setBodyWeightState] = useState(
    initialBodyWeightKg?.toString() ?? initialTarget?.bodyWeightKg?.toString() ?? ''
  );
  const [bodyweightMacros, setBodyweightMacros] = useState<MacroInputs>(() =>
    bodyweightInputsForTarget(initialTarget)
  );
  const [percentageMacros, setPercentageMacros] = useState<MacroInputs>(() =>
    percentageInputsForTarget(initialTarget)
  );
  const [macros, setMacros] = useState<MacroInputs>(initialMacros);

  function setBodyweightResult(nextMacros: MacroInputs, nextProfile: MacroProfile) {
    setMacros(nextMacros);
    if (nextProfile === 'none') return;
    const nextCalories = fromKcalInput(
      String(Math.round(Number(caloriesFromMacroGrams(nextMacros)) * derivedCalorieMultiplier))
    );
    setCaloriesState(nextCalories);
    onCaloriesChange?.(nextCalories);
  }

  function setCalories(value: string) {
    setManualCaloriesPending(false);
    setCaloriesState(value);
    onCaloriesChange?.(value);
    if (approach === 'bodyweight' || approach === 'none') return;
    if (approach === 'percentage') {
      setMacros(
        macroGramsFromSplit(toKcalInput(value), splitFromPercentageInputs(percentageMacros))
      );
      return;
    }
    if (profile === 'custom') {
      setMacros(macroGramsFromSplit(toKcalInput(value), percentagesFromMacroGrams(macros)));
    } else {
      setMacros(macroGramsFromCalories(toKcalInput(value), profile));
    }
  }

  function setManualCalories(value: string) {
    setCalories(value);
    setManualCaloriesPending(true);
  }

  function commitManualCalories() {
    if (!manualCaloriesPending) return;
    setManualCaloriesPending(false);
    if (derivedCalorieMultiplier === 1 || !calories.trim()) return;
    const baseCalories = Number(toKcalInput(calories));
    if (Number.isFinite(baseCalories) && baseCalories > 0) {
      setCalories(fromKcalInput(String(Math.round(baseCalories * derivedCalorieMultiplier))));
    }
  }

  function setProfile(value: MacroProfile) {
    if (value === 'none') {
      setApproachState('none');
      return;
    }
    setProfileState(value);
    if (value === 'custom') return;
    if (approach === 'bodyweight') {
      const inputs = bodyweightInputsForProfile(value);
      setBodyweightMacros(inputs);
      setBodyweightResult(macroGramsFromBodyweight(bodyWeight, value, inputs), value);
    } else if (approach === 'percentage') {
      const split = MACRO_PROFILE_SPLITS[value];
      const inputs = {
        protein: String(split.protein),
        carbs: String(split.carbs),
        fat: String(split.fat),
      };
      setPercentageMacros(inputs);
      setMacros(macroGramsFromSplit(toKcalInput(calories), split));
    } else {
      setMacros(macroGramsFromCalories(toKcalInput(calories), value));
    }
  }

  function setMacro(field: keyof MacroInputs, value: string) {
    setManualCaloriesPending(false);
    if (approach === 'bodyweight') {
      const bodyWeightKg = Number(bodyWeight);
      const inputs =
        profile === 'keto' && Number.isFinite(bodyWeightKg) && bodyWeightKg > 0
          ? {
              ...bodyweightMacros,
              carbs: String(Math.round((35 / bodyWeightKg) * 100) / 100),
            }
          : bodyweightMacros;
      const next = { ...inputs, [field]: value };
      setBodyweightMacros(next);
      setProfileState('custom');
      setBodyweightResult(macroGramsFromBodyweight(bodyWeight, 'custom', next), 'custom');
      return;
    }
    if (approach === 'percentage') {
      const next = { ...percentageMacros, [field]: value };
      setPercentageMacros(next);
      setProfileState('custom');
      setMacros(macroGramsFromSplit(toKcalInput(calories), splitFromPercentageInputs(next)));
      return;
    }
    const next = { ...macros, [field]: value };
    setMacros(next);
    setProfileState('custom');
    const nextCalories = fromKcalInput(
      String(Math.round(Number(caloriesFromMacroGrams(next)) * derivedCalorieMultiplier))
    );
    setCaloriesState(nextCalories);
    onCaloriesChange?.(nextCalories);
  }

  function setApproach(value: MacroApproach) {
    setApproachState(value);
    if (value === 'bodyweight') {
      const inputs =
        profile === 'custom'
          ? hasMacroInputs(bodyweightMacros)
            ? bodyweightMacros
            : macroGramsToBodyweightInputs(macros, bodyWeight)
          : bodyweightInputsForProfile(profile);
      if (inputs) {
        setBodyweightMacros(inputs);
        setBodyweightResult(macroGramsFromBodyweight(bodyWeight, profile, inputs), profile);
      }
    } else if (value === 'percentage') {
      const split =
        profile === 'custom'
          ? percentagesFromMacroGrams(macros)
          : profile === 'none'
            ? MACRO_PROFILE_SPLITS.standard
            : MACRO_PROFILE_SPLITS[profile];
      const inputs = {
        protein: String(split.protein),
        carbs: String(split.carbs),
        fat: String(split.fat),
      };
      setPercentageMacros(inputs);
      setMacros(macroGramsFromSplit(toKcalInput(calories), split));
    } else if (value === 'grams' && profile !== 'custom' && profile !== 'none') {
      setMacros(macroGramsFromCalories(toKcalInput(calories), profile));
    }
  }

  function syncBodyWeight(value: string) {
    setBodyWeightState(value);
    if (approach === 'bodyweight') {
      const inputs =
        profile === 'custom' && !hasMacroInputs(bodyweightMacros)
          ? macroGramsToBodyweightInputs(macros, value)
          : bodyweightMacros;
      if (inputs) {
        setBodyweightMacros(inputs);
        setBodyweightResult(macroGramsFromBodyweight(value, profile, inputs), profile);
      }
    }
  }

  function setBodyWeight(value: string) {
    syncBodyWeight(value);
    onBodyWeightChange?.(value);
  }

  function reset(value: string, target: Target | null, bodyWeightKg = initialBodyWeightKg) {
    setManualCaloriesPending(false);
    const nextProfile = profileForTarget(target);
    const nextApproach = approachForTarget(target);
    const nextMacros = target
      ? macroInputsForTarget(target, value)
      : macroGramsFromCalories(toKcalInput(value), 'standard');
    const nextCalories =
      nextApproach === 'bodyweight' && nextProfile !== 'none'
        ? fromKcalInput(caloriesFromMacroGrams(nextMacros))
        : value;
    setCaloriesState(nextCalories);
    setProfileState(nextProfile);
    setApproachState(nextApproach);
    setBodyWeightState(bodyWeightKg?.toString() ?? target?.bodyWeightKg?.toString() ?? '');
    setBodyweightMacros(bodyweightInputsForTarget(target));
    setPercentageMacros(percentageInputsForTarget(target));
    setMacros(nextMacros);
  }

  const manualCaloriesKcal = Number(toKcalInput(calories));
  const effectiveCalories =
    manualCaloriesPending &&
    derivedCalorieMultiplier !== 1 &&
    calories.trim() &&
    Number.isFinite(manualCaloriesKcal) &&
    manualCaloriesKcal > 0
      ? fromKcalInput(String(Math.round(manualCaloriesKcal * derivedCalorieMultiplier)))
      : calories;

  return {
    calories,
    effectiveCalories,
    profile,
    approach,
    bodyWeight,
    macros,
    bodyweightMacros,
    percentageMacros,
    percentages: approach === 'percentage' ? splitFromPercentageInputs(percentageMacros) : null,
    setCalories,
    setManualCalories,
    commitManualCalories,
    setProfile,
    setApproach,
    setBodyWeight,
    syncBodyWeight,
    setMacro,
    reset,
  };
}

export type MacroTargetEditorState = ReturnType<typeof useMacroTargetEditor>;
