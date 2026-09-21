import { useState } from 'react';
import type { MacroProfile, Target } from '@/types';
import {
  caloriesFromMacroGrams,
  macroGramsFromCalories,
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
  const [macros, setMacros] = useState<MacroInputs>(() =>
    initialTarget
      ? macroInputsForTarget(initialTarget, initialCalories)
      : macroGramsFromCalories(toKcalInput(initialCalories), 'standard')
  );

  function setCalories(value: string) {
    setCaloriesState(value);
    onCaloriesChange?.(value);
    if (profile === 'custom') {
      setMacros(macroGramsFromSplit(toKcalInput(value), percentagesFromMacroGrams(macros)));
    } else {
      setMacros(macroGramsFromCalories(toKcalInput(value), profile));
    }
  }

  function setProfile(value: MacroProfile) {
    setProfileState(value);
    if (value === 'custom') return;
    setMacros(macroGramsFromCalories(toKcalInput(calories), value));
  }

  function setMacro(field: keyof MacroInputs, value: string) {
    const next = { ...macros, [field]: value };
    setMacros(next);
    setProfileState('custom');
    const nextCalories = fromKcalInput(caloriesFromMacroGrams(next));
    setCaloriesState(nextCalories);
    onCaloriesChange?.(nextCalories);
  }

  function reset(value: string, target: Target | null) {
    setCaloriesState(value);
    setProfileState(profileForTarget(target));
    setMacros(
      target
        ? macroInputsForTarget(target, value)
        : macroGramsFromCalories(toKcalInput(value), 'standard')
    );
  }

  return {
    calories,
    profile,
    macros,
    percentages: macroSplitForProfile(profile, macros),
    setCalories,
    setProfile,
    setMacro,
    reset,
  };
}

export type MacroTargetEditorState = ReturnType<typeof useMacroTargetEditor>;
