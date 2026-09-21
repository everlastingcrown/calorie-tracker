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
  onCaloriesChange?: (value: string) => void
) {
  const [calories, setCaloriesState] = useState(initialCalories);
  const [profile, setProfileState] = useState<MacroProfile>(() => profileForTarget(initialTarget));
  const [approach, setApproachState] = useState<MacroApproach>(() =>
    approachForTarget(initialTarget)
  );
  const [bodyWeight, setBodyWeightState] = useState(initialTarget?.bodyWeightKg?.toString() ?? '');
  const [bodyweightMacros, setBodyweightMacros] = useState<MacroInputs>(() =>
    bodyweightInputsForTarget(initialTarget)
  );
  const [macros, setMacros] = useState<MacroInputs>(() =>
    initialTarget
      ? macroInputsForTarget(initialTarget, initialCalories)
      : macroGramsFromCalories(toKcalInput(initialCalories), 'standard')
  );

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
      setMacros(macroGramsFromBodyweight(bodyWeight, value, inputs));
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
      setMacros(macroGramsFromBodyweight(bodyWeight, 'custom', next));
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
      setMacros(macroGramsFromBodyweight(bodyWeight, profile, inputs));
    } else {
      if (profile !== 'custom') {
        setMacros(macroGramsFromCalories(toKcalInput(calories), profile));
      }
    }
  }

  function setBodyWeight(value: string) {
    setBodyWeightState(value);
    setMacros(macroGramsFromBodyweight(value, profile, bodyweightMacros));
  }

  function reset(value: string, target: Target | null) {
    setCaloriesState(value);
    setProfileState(profileForTarget(target));
    setApproachState(approachForTarget(target));
    setBodyWeightState(target?.bodyWeightKg?.toString() ?? '');
    setBodyweightMacros(bodyweightInputsForTarget(target));
    setMacros(
      target
        ? macroInputsForTarget(target, value)
        : macroGramsFromCalories(toKcalInput(value), 'standard')
    );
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
    setMacro,
    reset,
  };
}

export type MacroTargetEditorState = ReturnType<typeof useMacroTargetEditor>;
