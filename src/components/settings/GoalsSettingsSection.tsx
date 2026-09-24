import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { CalorieTargetCalculator } from '@/components/CalorieTargetCalculator';
import { MacroTargetEditor } from '@/components/MacroTargetEditor';
import { useMacroTargetEditor } from '@/hooks/useMacroTargetEditor';
import {
  convertEnergyInputValue,
  energyUnitLabel,
  formatEnergy,
  formatEnergyInputValue,
  preferredEnergyInputToKcal,
  usePreferencesStore,
} from '@/stores/preferencesStore';
import { useTargetsStore } from '@/stores/targetsStore';
import { useUserProfileStore } from '@/stores/userProfileStore';
import type { Target } from '@/types';
import {
  CALORIE_TARGET_GUARDRAILS,
  isCalorieTargetInRange,
  type TargetCalculatorResult,
} from '@/utils/calorieTargets';
import { localDateString } from '@/utils/date';
import { isMacroPercentageSplitValid, macroGramsFromSplit } from '@/utils/macroProfiles';
import { SettingsToggleRow } from './SettingsToggleRow';
import {
  changedGoalFields,
  formatGoalSaveFeedback,
  generateId,
  hasPendingGoalChanges,
} from './settingsUtils';

interface GoalsSettingsSectionProps {
  isDark: boolean;
  cardStyle: { backgroundColor: string; borderColor: string };
  cardTitleStyle: { color: string };
  inputStyle: { backgroundColor: string; color: string };
  labelStyle: { color: string };
  sectionTitleStyle: { color: string };
}

function optionalPositive(value: string): number | null | undefined {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export function GoalsSettingsSection({
  isDark,
  cardStyle,
  cardTitleStyle,
  inputStyle,
  labelStyle,
  sectionTitleStyle,
}: GoalsSettingsSectionProps) {
  const preferences = usePreferencesStore((state) => state.preferences);
  const setIncreaseTargetForPositiveExercise = usePreferencesStore(
    (state) => state.setIncreaseTargetForPositiveExercise
  );
  const setReduceTargetForNegativeExercise = usePreferencesStore(
    (state) => state.setReduceTargetForNegativeExercise
  );
  const currentTarget = useTargetsStore((state) => state.currentTarget);
  const loadCurrentTarget = useTargetsStore((state) => state.loadCurrentTarget);
  const saveTarget = useTargetsStore((state) => state.saveTarget);
  const profileBodyWeightKg = useUserProfileStore((state) => state.profile?.bodyWeightKg ?? null);
  const loadProfile = useUserProfileStore((state) => state.loadProfile);
  const setProfileBodyWeightKg = useUserProfileStore((state) => state.setBodyWeightKg);
  const targetInputDraft = useTargetsStore((state) => state.targetInputDraft);
  const setTargetInputDraft = useTargetsStore((state) => state.setTargetInputDraft);
  const clearTargetInputDraft = useTargetsStore((state) => state.clearTargetInputDraft);
  const editor = useMacroTargetEditor(
    '',
    null,
    (value) => String(preferredEnergyInputToKcal(Number(value), preferences.units)),
    (value) => formatEnergyInputValue(Number(value), preferences.units),
    (value) => setTargetInputDraft({ value, units: preferences.units }),
    profileBodyWeightKg,
    (value) => {
      const parsed = Number(value.trim());
      if (!value.trim()) {
        setProfileBodyWeightKg(null, preferences.measurementSystem);
      } else if (Number.isFinite(parsed) && parsed > 0) {
        setProfileBodyWeightKg(parsed, preferences.measurementSystem);
      }
    }
  );
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [targetSaveMessage, setTargetSaveMessage] = useState<string | null>(null);
  const parsedTargetCalories = preferredEnergyInputToKcal(
    Number(editor.calories.trim()),
    preferences.units
  );
  const targetIsValid =
    editor.calories.trim() !== '' && isCalorieTargetInRange(parsedTargetCalories);
  const macroValidationMessage =
    editor.approach === 'percentage' && !isMacroPercentageSplitValid(editor.percentages)
      ? 'Macro percentages must each be greater than 0 and total 100%.'
      : null;
  const targetValidationMessage = targetIsValid
    ? null
    : `Enter a daily calorie target from ${formatEnergy(CALORIE_TARGET_GUARDRAILS.minimumTargetCalories, preferences.units)} to ${formatEnergy(CALORIE_TARGET_GUARDRAILS.maximumTargetCalories, preferences.units)}.`;

  useEffect(() => {
    loadCurrentTarget(localDateString());
    loadProfile();
  }, [loadCurrentTarget, loadProfile]);

  useEffect(() => {
    if (!currentTarget) return;
    if (profileBodyWeightKg == null && currentTarget.bodyWeightKg != null) {
      setProfileBodyWeightKg(currentTarget.bodyWeightKg, preferences.measurementSystem);
    }
    const displayValue = targetInputDraft
      ? convertEnergyInputValue(targetInputDraft.value, targetInputDraft.units, preferences.units)
      : formatEnergyInputValue(currentTarget.calories, preferences.units);
    editor.reset(displayValue, currentTarget, profileBodyWeightKg);
    // Reset only when persisted data or display units change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTarget, preferences.units]);

  useEffect(() => {
    if (
      profileBodyWeightKg == null ||
      editor.bodyWeight === String(profileBodyWeightKg) ||
      currentTarget?.bodyWeightKg === profileBodyWeightKg
    )
      return;
    editor.syncBodyWeight(String(profileBodyWeightKg));
    // Synchronize only when bodyweight changes outside this editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileBodyWeightKg]);

  function targetFromEditor(calorieOverride?: number, showValidation = true): Target | null {
    const calories =
      calorieOverride ??
      Math.round(preferredEnergyInputToKcal(Number(editor.calories.trim()), preferences.units));
    if (!isCalorieTargetInRange(calories)) {
      if (showValidation)
        Alert.alert('Invalid value', targetValidationMessage ?? 'Enter a valid calorie target.');
      return null;
    }

    if (editor.approach === 'percentage' && !isMacroPercentageSplitValid(editor.percentages)) {
      if (showValidation)
        Alert.alert(
          'Invalid value',
          'Macro percentages must each be greater than 0 and total 100%.'
        );
      return null;
    }

    const bodyWeightKg =
      editor.approach === 'bodyweight' ? optionalPositive(editor.bodyWeight) : null;
    if (bodyWeightKg === undefined || (editor.approach === 'bodyweight' && bodyWeightKg === null)) {
      if (showValidation)
        Alert.alert(
          'Invalid value',
          'Please enter a valid bodyweight greater than 0 kg for the bodyweight approach.'
        );
      return null;
    }
    const macroInputs =
      editor.approach === 'percentage' && calorieOverride && editor.percentages
        ? macroGramsFromSplit(String(calories), editor.percentages)
        : editor.macros;
    const proteinG = editor.approach === 'none' ? null : optionalPositive(macroInputs.protein);
    const carbsG = editor.approach === 'none' ? null : optionalPositive(macroInputs.carbs);
    const fatG = editor.approach === 'none' ? null : optionalPositive(macroInputs.fat);
    if (proteinG === undefined || carbsG === undefined || fatG === undefined) {
      if (showValidation)
        Alert.alert('Invalid value', 'Macro targets must be empty or greater than 0.');
      return null;
    }

    return {
      id: generateId(),
      calories,
      macroTargetMode: editor.approach === 'percentage' ? 'percentage' : 'grams',
      macroApproach: editor.approach,
      bodyWeightKg,
      proteinGPerKg:
        editor.approach === 'bodyweight' && editor.profile === 'custom'
          ? (optionalPositive(editor.bodyweightMacros.protein) ?? null)
          : null,
      carbsGPerKg:
        editor.approach === 'bodyweight' && editor.profile === 'custom'
          ? (optionalPositive(editor.bodyweightMacros.carbs) ?? null)
          : null,
      fatGPerKg:
        editor.approach === 'bodyweight' && editor.profile === 'custom'
          ? (optionalPositive(editor.bodyweightMacros.fat) ?? null)
          : null,
      macroProfile: editor.profile,
      proteinG,
      carbsG,
      fatG,
      proteinPercent:
        editor.approach === 'percentage' ? (editor.percentages?.protein ?? null) : null,
      carbsPercent: editor.approach === 'percentage' ? (editor.percentages?.carbs ?? null) : null,
      fatPercent: editor.approach === 'percentage' ? (editor.percentages?.fat ?? null) : null,
      effectiveFrom: localDateString(),
    };
  }

  function persistTarget(target: Target) {
    clearTargetInputDraft();
    const saveMessage = formatGoalSaveFeedback(changedGoalFields(currentTarget, target));
    saveTarget(target);
    setTargetSaveMessage(saveMessage);
  }

  function handleSaveTarget() {
    const target = targetFromEditor();
    if (target) persistTarget(target);
  }

  function handleApplyCalculatedTarget(calculatorResult: TargetCalculatorResult) {
    const target = targetFromEditor(calculatorResult.targetCalories);
    if (!target) return;
    persistTarget({ ...target, maintenanceCalories: calculatorResult.tdee });
    setCalculatorOpen(false);
  }

  const draftTarget = targetFromEditor(undefined, false);
  const saveDisabled =
    !targetIsValid ||
    !!macroValidationMessage ||
    (draftTarget ? !hasPendingGoalChanges(currentTarget, draftTarget) : false);

  return (
    <>
      <Text className="text-xs font-semibold uppercase mb-2" style={sectionTitleStyle}>
        Goals
      </Text>
      <View
        className="rounded-2xl px-4 py-4 mb-4 border"
        style={cardStyle}
        testID="settings-target-card"
      >
        <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
          Daily calorie and macro targets
        </Text>
        <Text className="text-xs text-gray-400 mb-3">
          Choose grams, percentage, bodyweight, or no macro targets.
        </Text>
        <MacroTargetEditor
          editor={editor}
          energyUnit={energyUnitLabel(preferences.units)}
          calorieAccessibilityLabel={`Daily calorie target input (${energyUnitLabel(preferences.units)})`}
          inputStyle={{ ...inputStyle, borderColor: cardStyle.borderColor }}
          labelColor={labelStyle.color}
          calorieValidationMessage={targetValidationMessage}
          macroValidationMessage={macroValidationMessage}
        />
        {targetSaveMessage ? (
          <View
            className="mt-3 rounded-xl border border-emerald-500 bg-emerald-50 dark:bg-emerald-950 px-3 py-3"
            accessibilityLiveRegion="polite"
            accessibilityLabel={targetSaveMessage}
          >
            <Text className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
              {targetSaveMessage}
            </Text>
          </View>
        ) : null}
        <Pressable
          onPress={handleSaveTarget}
          disabled={saveDisabled}
          className="bg-emerald-500 rounded-xl px-5 py-3 mt-4 disabled:cursor-not-allowed"
          style={{ opacity: saveDisabled ? 0.5 : 1 }}
          accessibilityRole="button"
          accessibilityLabel="Save"
          accessibilityState={{ disabled: saveDisabled }}
          accessibilityHint={saveDisabled ? 'Change a goal setting to enable saving.' : undefined}
        >
          <Text className="text-white font-semibold text-center">Save</Text>
        </Pressable>
        <Pressable
          onPress={() => setCalculatorOpen((open) => !open)}
          className="mt-4 border border-emerald-500 rounded-xl px-4 py-3"
          accessibilityRole="button"
          accessibilityLabel="Open target calorie calculator"
        >
          <Text className="text-emerald-600 font-semibold text-center">
            {calculatorOpen ? 'Hide calculator' : 'Calculate from body metrics'}
          </Text>
        </Pressable>
        {calculatorOpen ? (
          <View className="mt-4 border-t pt-4" style={{ borderColor: cardStyle.borderColor }}>
            <CalorieTargetCalculator onApply={handleApplyCalculatedTarget} />
          </View>
        ) : null}
      </View>
      <View
        className="rounded-2xl px-4 py-4 mb-4 border"
        style={cardStyle}
        testID="settings-exercise-target-card"
      >
        <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
          Exercise target adjustment
        </Text>
        <Text className="text-xs text-gray-400 mb-1">
          Choose how exercise adjusts your daily calorie target. Changes apply immediately.
        </Text>
        <SettingsToggleRow
          label="Increase target for positive exercise offsets"
          description="Increase today's target when synced calories exceed your maintenance baseline."
          value={preferences.increaseTargetForPositiveExercise}
          onValueChange={setIncreaseTargetForPositiveExercise}
          isDark={isDark}
          accessibilityLabel="Increase calorie target for positive exercise offsets"
        />
        <SettingsToggleRow
          label="Reduce target for negative exercise offsets"
          description="Reduce today's target when synced calories are below your maintenance baseline."
          value={preferences.reduceTargetForNegativeExercise}
          onValueChange={setReduceTargetForNegativeExercise}
          isDark={isDark}
          accessibilityLabel="Reduce calorie target for negative exercise offsets"
          isLast
        />
      </View>
    </>
  );
}
