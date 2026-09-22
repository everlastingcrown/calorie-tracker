import { useState } from 'react';
import type { MacroApproach, MacroProfile, Target } from '@/types';
import {
  approachForTarget,
  bodyweightInputsForProfile,
  bodyweightInputsForTarget,
  caloriesFromMacroGrams,
  macroGramsFromCalories,
  macroGramsFromBodyweight,
  macroGramsFromSplit,
  macroInputsForTarget,
  macroSplitForProfile,
  percentagesFromMacroGrams,
  profileForTarget,
  type MacroInputs,
} from '@/utils/macroProfiles';

export function useMacroTargetEditor(
  initialCalories: string,
  initialTarget: Target | null = null,
  toKcalInput: (value: string) => string = (value) => value,
  fromKcalInput: (value: string) => string = (value) => value,
  onCaloriesChange?: (value: string) => void,
  initialBodyWeightKg?: number | null,
  onBodyWeightChange?: (value: string) => void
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
  const [macros, setMacros] = useState<MacroInputs>(initialMacros);

  function setBodyweightResult(nextMacros: MacroInputs, nextProfile: MacroProfile) {
    setMacros(nextMacros);
    if (nextProfile === 'none') return;
    const nextCalories = fromKcalInput(caloriesFromMacroGrams(nextMacros));
    setCaloriesState(nextCalories);
    onCaloriesChange?.(nextCalories);
  }

  function setCalories(value: string) {
    setCaloriesState(value);
    onCaloriesChange?.(value);
    if (approach === 'bodyweight') return;
    if (profile === 'custom') {
      setMacros(macroGramsFromSplit(toKcalInput(value), percentagesFromMacroGrams(macros)));
    } else {
      setMacros(macroGramsFromCalories(toKcalInput(value), profile));
    }
  }

  function setProfile(value: MacroProfile) {
    setProfileState(value);
    if (value === 'custom') return;
    if (approach === 'bodyweight') {
      const inputs = bodyweightInputsForProfile(value);
      setBodyweightMacros(inputs);
      setBodyweightResult(macroGramsFromBodyweight(bodyWeight, value, inputs), value);
    } else {
      setMacros(macroGramsFromCalories(toKcalInput(calories), value));
    }
  }

  function setMacro(field: keyof MacroInputs, value: string) {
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
    const next = { ...macros, [field]: value };
    setMacros(next);
    setProfileState('custom');
    const nextCalories = fromKcalInput(caloriesFromMacroGrams(next));
    setCaloriesState(nextCalories);
    onCaloriesChange?.(nextCalories);
  }

  function setApproach(value: MacroApproach) {
    setApproachState(value);
    if (value === 'bodyweight') {
      const inputs = profile === 'custom' ? bodyweightMacros : bodyweightInputsForProfile(profile);
      setBodyweightMacros(inputs);
      setBodyweightResult(macroGramsFromBodyweight(bodyWeight, profile, inputs), profile);
    } else {
      if (profile !== 'custom') {
        setMacros(macroGramsFromCalories(toKcalInput(calories), profile));
      }
    }
  }

  function syncBodyWeight(value: string) {
    setBodyWeightState(value);
    setBodyweightResult(macroGramsFromBodyweight(value, profile, bodyweightMacros), profile);
  }

  function setBodyWeight(value: string) {
    syncBodyWeight(value);
    onBodyWeightChange?.(value);
  }

  function reset(value: string, target: Target | null, bodyWeightKg = initialBodyWeightKg) {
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
    setMacros(nextMacros);
  }

  return {
    calories,
    profile,
    approach,
    bodyWeight,
    macros,
    bodyweightMacros,
    percentages: approach === 'percentage' ? macroSplitForProfile(profile, macros) : null,
    setCalories,
    setProfile,
    setApproach,
    setBodyWeight,
    syncBodyWeight,
    setMacro,
    reset,
  };
}

export type MacroTargetEditorState = ReturnType<typeof useMacroTargetEditor>;
