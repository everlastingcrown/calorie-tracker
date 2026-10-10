import { useState } from 'react';
import type { MacroApproach, MacroProfile, Target } from '@/types';
import {
  adjustUnlockedMacros,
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
  type MacroLocks,
} from '@/utils/macroProfiles';

function hasMacroInputs(inputs: MacroInputs): boolean {
  return Object.values(inputs).some((value) => value.trim() !== '');
}

function displayedBodyweightInputs(target: Target | null, grams: MacroInputs): MacroInputs {
  const baseline = target?.macroEditorState?.lockedInputs ?? bodyweightInputsForTarget(target);
  if (!target?.macroEditorState) return baseline;
  const entered = macroGramsToBodyweightInputs(grams, String(target.bodyWeightKg ?? ''));
  return {
    protein: target.macroEditorState.locks.protein
      ? baseline.protein
      : (entered?.protein ?? baseline.protein),
    carbs: target.macroEditorState.locks.carbs
      ? baseline.carbs
      : target.macroProfile === 'keto'
        ? grams.carbs
        : (entered?.carbs ?? baseline.carbs),
    fat: target.macroEditorState.locks.fat ? baseline.fat : (entered?.fat ?? baseline.fat),
  };
}

function editorSnapshot(values: {
  calories: string;
  profile: MacroProfile;
  approach: MacroApproach;
  bodyWeight: string;
  bodyweightMacros: MacroInputs;
  lockedBodyweightMacros: MacroInputs;
  percentageMacros: MacroInputs;
  macros: MacroInputs;
  macroLocks: MacroLocks;
}): string {
  const { calories, profile, approach } = values;
  return JSON.stringify({
    calories,
    profile,
    approach,
    ...(approach === 'grams' ? { macros: values.macros } : {}),
    ...(approach === 'percentage' ? { percentageMacros: values.percentageMacros } : {}),
    ...(approach === 'bodyweight'
      ? {
          bodyWeight: values.bodyWeight,
          bodyweightMacros: values.bodyweightMacros,
          lockedBodyweightMacros: values.lockedBodyweightMacros,
          macros: values.macros,
          macroLocks: values.macroLocks,
        }
      : {}),
  });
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
  const initialMacros =
    initialTarget?.macroApproach === 'bodyweight' && initialTarget.macroEditorState
      ? initialTarget.macroEditorState.chosenGrams
      : initialTarget?.macroApproach === 'bodyweight'
        ? macroGramsFromBodyweight(
            String(initialTarget.bodyWeightKg ?? ''),
            profileForTarget(initialTarget),
            bodyweightInputsForTarget(initialTarget)
          )
        : initialTarget
          ? macroInputsForTarget(initialTarget, toKcalInput(initialCalories))
          : macroGramsFromCalories(toKcalInput(initialCalories), 'standard');
  const resolvedInitialCalories = initialCalories;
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
    displayedBodyweightInputs(initialTarget, initialMacros)
  );
  const [lockedBodyweightMacros, setLockedBodyweightMacros] = useState<MacroInputs>(
    () => initialTarget?.macroEditorState?.lockedInputs ?? bodyweightInputsForTarget(initialTarget)
  );
  const [percentageMacros, setPercentageMacros] = useState<MacroInputs>(() =>
    percentageInputsForTarget(initialTarget)
  );
  const [macros, setMacros] = useState<MacroInputs>(initialMacros);
  const [macroLocks, setMacroLocks] = useState<MacroLocks>(
    initialTarget?.macroEditorState?.locks ?? { protein: true, carbs: false, fat: true }
  );
  const snapshot = () =>
    editorSnapshot({
      calories,
      profile,
      approach,
      bodyWeight,
      bodyweightMacros,
      lockedBodyweightMacros,
      percentageMacros,
      macros,
      macroLocks,
    });
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);

  function toggleMacroLock(field: keyof MacroInputs) {
    const nextLocks = { ...macroLocks, [field]: !macroLocks[field] };
    setMacroLocks(nextLocks);
    if (approach !== 'bodyweight' || !nextLocks[field]) return;
    const derived = macroGramsFromBodyweight(bodyWeight, profile, lockedBodyweightMacros);
    const next = { ...macros, [field]: derived[field] };
    const previousCalories = Number(caloriesFromMacroGrams(macros));
    const adjusted = adjustUnlockedMacros(next, previousCalories, nextLocks);
    const result = adjusted.error ? next : adjusted.macros;
    setMacros(result);
    setBodyweightMacros((current) => ({
      ...current,
      [field]: lockedBodyweightMacros[field],
      ...Object.fromEntries(
        (['protein', 'carbs', 'fat'] as const)
          .filter((key) => !nextLocks[key])
          .map((key) => [
            key,
            macroGramsToBodyweightInputs(result, bodyWeight)?.[key] ?? current[key],
          ])
      ),
    }));
  }

  function setBodyweightResult(nextMacros: MacroInputs) {
    setMacros(nextMacros);
  }

  function setCalories(value: string) {
    setManualCaloriesPending(false);
    setCaloriesState(value);
    onCaloriesChange?.(value);
    if (approach === 'none') return;
    if (approach === 'bodyweight') return;
    if (approach === 'percentage') {
      setMacros(
        macroGramsFromSplit(toKcalInput(value), splitFromPercentageInputs(percentageMacros))
      );
      return;
    }
    if (profile !== 'custom') {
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
      setLockedBodyweightMacros(inputs);
      setBodyweightResult(macroGramsFromBodyweight(bodyWeight, value, inputs));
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
      if (macroLocks[field]) {
        setLockedBodyweightMacros((current) => ({ ...current, [field]: value }));
        setProfileState('custom');
      }
      setBodyweightResult(macroGramsFromBodyweight(bodyWeight, 'custom', next));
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
  }

  function setApproach(value: MacroApproach) {
    setManualCaloriesPending(false);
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
        setLockedBodyweightMacros(inputs);
        setBodyweightResult(macroGramsFromBodyweight(bodyWeight, profile, inputs));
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
        setBodyweightResult(macroGramsFromBodyweight(value, profile, inputs));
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
    const nextMacros =
      target?.macroApproach === 'bodyweight' && target.macroEditorState
        ? target.macroEditorState.chosenGrams
        : target
          ? macroInputsForTarget(target, toKcalInput(value))
          : macroGramsFromCalories(toKcalInput(value), 'standard');
    const nextCalories = value;
    setCaloriesState(nextCalories);
    setProfileState(nextProfile);
    setApproachState(nextApproach);
    setBodyWeightState(bodyWeightKg?.toString() ?? target?.bodyWeightKg?.toString() ?? '');
    setBodyweightMacros(displayedBodyweightInputs(target, nextMacros));
    setLockedBodyweightMacros(
      target?.macroEditorState?.lockedInputs ?? bodyweightInputsForTarget(target)
    );
    setPercentageMacros(percentageInputsForTarget(target));
    setMacros(nextMacros);
    setMacroLocks(target?.macroEditorState?.locks ?? { protein: true, carbs: false, fat: true });
    setSavedSnapshot(
      editorSnapshot({
        calories: nextCalories,
        profile: nextProfile,
        approach: nextApproach,
        bodyWeight: bodyWeightKg?.toString() ?? target?.bodyWeightKg?.toString() ?? '',
        bodyweightMacros: displayedBodyweightInputs(target, nextMacros),
        lockedBodyweightMacros:
          target?.macroEditorState?.lockedInputs ?? bodyweightInputsForTarget(target),
        percentageMacros: percentageInputsForTarget(target),
        macros: nextMacros,
        macroLocks: target?.macroEditorState?.locks ?? { protein: true, carbs: false, fat: true },
      })
    );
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
    macroCalories: approach === 'none' ? null : Number(caloriesFromMacroGrams(macros)) || null,
    macroLocks,
    isDirty: snapshot() !== savedSnapshot,
    markSaved: () => setSavedSnapshot(snapshot()),
    toggleMacroLock,
    bodyweightMacros,
    lockedBodyweightMacros,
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
