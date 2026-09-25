/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { CalorieTargetCalculator } from '@/components/CalorieTargetCalculator';
import { ModalKeyboardView, modalKeyboardBackdropStyle } from '@/components/ModalKeyboardView';
import { UnifiedTargetCalculator } from '@/components/UnifiedTargetCalculator';
import { useMacroTargetEditor } from '@/hooks/useMacroTargetEditor';
import {
  createEmptyCalorieTargetCalculatorDraft,
  useCalorieTargetCalculatorStore,
} from '@/stores/calorieTargetCalculatorStore';
import type { CalorieTargetCalculatorDraft } from '@/utils/calorieTargetCalculatorDraft';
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
import { saveUnifiedTarget } from '@/utils/saveUnifiedTarget';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { finalMacroGrams, finalTargetCalories } from '@/utils/finalMacros';
import { getMaximumWeightChangeRateKgPerWeek, poundsToKg } from '@/utils/calorieTargets';
import { isMacroPercentageSplitValid } from '@/utils/macroProfiles';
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
  const profileBodyWeightKg = useUserProfileStore((state) => state.profile?.bodyWeightKg ?? null);
  const loadProfile = useUserProfileStore((state) => state.loadProfile);
  const setProfileBodyWeightKg = useUserProfileStore((state) => state.setBodyWeightKg);
  const storedCalculatorDraft = useCalorieTargetCalculatorStore((state) => state.draft);
  const loadCalculatorDraft = useCalorieTargetCalculatorStore((state) => state.loadDraft);
  const [calculatorDraft, setCalculatorDraft] = useState<CalorieTargetCalculatorDraft>(
    createEmptyCalorieTargetCalculatorDraft
  );
  const [openedCalculatorDraft, setOpenedCalculatorDraft] = useState<CalorieTargetCalculatorDraft>(
    createEmptyCalorieTargetCalculatorDraft
  );
  const [calculatedResult, setCalculatedResult] = useState<TargetCalculatorResult | null>(null);
  const [calculatorVisible, setCalculatorVisible] = useState(false);
  const [popupDraft, setPopupDraft] = useState<CalorieTargetCalculatorDraft>(
    createEmptyCalorieTargetCalculatorDraft
  );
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
    (value) =>
      setCalculatorDraft((draft) => ({ ...draft, metric: { ...draft.metric, weight: value } }))
  );
  const [targetSaveMessage, setTargetSaveMessage] = useState<string | null>(null);
  const baseCalories = Math.round(
    preferredEnergyInputToKcal(Number(editor.calories.trim()), preferences.units)
  );
  const weeklyRateInput = calculatorDraft[preferences.measurementSystem].weeklyRate;
  const parsedWeeklyRate = Number(weeklyRateInput);
  const weeklyRateKg =
    calculatorDraft.goal === 'maintain' ||
    !Number.isFinite(parsedWeeklyRate) ||
    parsedWeeklyRate <= 0
      ? null
      : preferences.measurementSystem === 'metric'
        ? parsedWeeklyRate
        : poundsToKg(parsedWeeklyRate);
  const weeklyRateInvalid =
    calculatorDraft.goal !== 'maintain' &&
    (weeklyRateKg === null ||
      weeklyRateKg > getMaximumWeightChangeRateKgPerWeek(calculatorDraft.goal));
  const finalCalculation = finalTargetCalories(
    baseCalories,
    calculatorDraft.activity,
    calculatorDraft.goal,
    weeklyRateKg
  );
  const parsedTargetCalories = finalCalculation.calories;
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
    loadCalculatorDraft();
  }, [loadCurrentTarget, loadProfile, loadCalculatorDraft]);

  useEffect(() => {
    const stored = storedCalculatorDraft ?? createEmptyCalorieTargetCalculatorDraft();
    let snapshot =
      profileBodyWeightKg != null && !stored.metric.weight
        ? { ...stored, metric: { ...stored.metric, weight: String(profileBodyWeightKg) } }
        : stored;
    if (currentTarget?.baseCalories != null) {
      const weeklyRate =
        currentTarget.weeklyRateKg == null
          ? null
          : preferences.measurementSystem === 'metric'
            ? currentTarget.weeklyRateKg
            : Math.round(currentTarget.weeklyRateKg * 2.20462 * 100) / 100;
      snapshot = {
        ...snapshot,
        activity: currentTarget.activityLevel ?? 'none',
        goal: currentTarget.weightGoal ?? 'maintain',
        [preferences.measurementSystem]:
          weeklyRate == null
            ? snapshot[preferences.measurementSystem]
            : { ...snapshot[preferences.measurementSystem], weeklyRate: String(weeklyRate) },
      };
    }
    setCalculatorDraft(snapshot);
    setOpenedCalculatorDraft(snapshot);
  }, [storedCalculatorDraft, profileBodyWeightKg, currentTarget, preferences.measurementSystem]);

  useEffect(() => {
    if (!currentTarget) return;
    if (profileBodyWeightKg == null && currentTarget.bodyWeightKg != null) {
      setProfileBodyWeightKg(currentTarget.bodyWeightKg, preferences.measurementSystem);
    }
    const displayValue = targetInputDraft
      ? convertEnergyInputValue(targetInputDraft.value, targetInputDraft.units, preferences.units)
      : formatEnergyInputValue(
          currentTarget.baseCalories ?? currentTarget.calories,
          preferences.units
        );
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

  function targetFromEditor(showValidation = true): Target | null {
    const calories = parsedTargetCalories;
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
    if (weeklyRateInvalid) {
      if (showValidation)
        Alert.alert('Invalid value', 'Enter a gradual weekly rate greater than zero.');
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
    const macroInputs = editor.macros;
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
      baseCalories,
      activityLevel: calculatorDraft.activity,
      weightGoal: calculatorDraft.goal,
      weeklyRateKg,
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
    const saveMessage = formatGoalSaveFeedback(changedGoalFields(currentTarget, target));
    const weight = Number(editor.bodyWeight);
    saveUnifiedTarget(
      target,
      calculatorDraft,
      editor.bodyWeight.trim() && Number.isFinite(weight) && weight > 0 ? weight : null,
      preferences.measurementSystem
    );
    clearTargetInputDraft();
    setOpenedCalculatorDraft(calculatorDraft);
    setTargetSaveMessage(saveMessage);
  }

  function handleSaveTarget() {
    const target = targetFromEditor();
    if (target)
      persistTarget({
        ...target,
        maintenanceCalories: calculatedResult?.tdee ?? currentTarget?.maintenanceCalories ?? null,
        goalAdjustmentCalories: finalCalculation.goalAdjustmentCalories,
      });
  }

  function handleReset() {
    const displayValue = currentTarget
      ? formatEnergyInputValue(
          currentTarget.baseCalories ?? currentTarget.calories,
          preferences.units
        )
      : '';
    editor.reset(displayValue, currentTarget, profileBodyWeightKg);
    setCalculatorDraft(openedCalculatorDraft);
    setCalculatedResult(null);
    clearTargetInputDraft();
    setTargetSaveMessage(null);
  }

  function openCalculator() {
    if (editor.approach === 'bodyweight') return;
    setPopupDraft(calculatorDraft);
    setCalculatorVisible(true);
  }

  function applyCalculatorResult(result: TargetCalculatorResult) {
    if (editor.approach === 'bodyweight') return;
    setCalculatorDraft(popupDraft);
    setCalculatedResult(result);
    // The daily input holds the base target; activity and goal adjustments are applied below.
    editor.setCalories(formatEnergyInputValue(Math.round(result.bmr * 1.55), preferences.units));
    if (popupDraft.metric.weight.trim()) editor.syncBodyWeight(popupDraft.metric.weight);
    setCalculatorVisible(false);
  }

  const draftTarget = targetFromEditor(false);
  const saveDisabled =
    !targetIsValid ||
    !!macroValidationMessage ||
    weeklyRateInvalid ||
    (draftTarget
      ? !hasPendingGoalChanges(currentTarget, draftTarget) &&
        JSON.stringify(calculatorDraft) === JSON.stringify(openedCalculatorDraft)
      : false);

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
        <UnifiedTargetCalculator
          editor={editor}
          draft={calculatorDraft}
          onDraftChange={(next) => {
            setCalculatorDraft(next);
            if (next.metric.weight !== calculatorDraft.metric.weight && next.metric.weight.trim()) {
              editor.syncBodyWeight(next.metric.weight);
            }
          }}
          onOpenCalculator={openCalculator}
          calculatorDisabled={editor.approach === 'bodyweight'}
          onSave={handleSaveTarget}
          onReset={handleReset}
          saveDisabled={saveDisabled}
          energyUnit={energyUnitLabel(preferences.units)}
          calorieAccessibilityLabel={`Daily calorie target input (${energyUnitLabel(preferences.units)})`}
          inputStyle={{ ...inputStyle, borderColor: cardStyle.borderColor }}
          labelColor={labelStyle.color}
          calorieValidationMessage={targetValidationMessage}
          macroValidationMessage={macroValidationMessage}
        />
        {draftTarget ? (
          <View
            className="mt-3 rounded-xl border border-gray-200 p-3 dark:border-gray-700"
            testID="final-target-review"
          >
            <Text className="text-xs font-semibold uppercase text-gray-500 dark:text-gray-400">
              Final macros
            </Text>
            <Text className="mt-1 text-sm" style={cardTitleStyle}>
              {formatEnergy(draftTarget.calories, preferences.units)}/day · P{' '}
              {finalMacroGrams(draftTarget).protein ?? '—'}g · C{' '}
              {finalMacroGrams(draftTarget).carbs ?? '—'}g · F{' '}
              {finalMacroGrams(draftTarget).fat ?? '—'}g
            </Text>
          </View>
        ) : null}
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
      </View>
      <Modal
        visible={calculatorVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCalculatorVisible(false)}
      >
        <ModalKeyboardView>
          <Pressable
            style={modalKeyboardBackdropStyle}
            onPress={() => setCalculatorVisible(false)}
            accessibilityLabel="Dismiss target calorie calculator"
          />
          <View
            className="mx-3 rounded-t-2xl border px-4 pt-4 pb-2"
            style={{ ...cardStyle, maxHeight: '95%' }}
            accessibilityLabel="Target calorie calculator"
            accessibilityViewIsModal
            testID="target-calorie-calculator-modal"
          >
            <View className="flex-row items-center justify-between mb-2">
              <Text className="text-lg font-bold" style={cardTitleStyle} accessibilityRole="header">
                Target calorie calculator
              </Text>
              <Pressable
                onPress={() => setCalculatorVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close target calorie calculator"
                className="rounded-lg px-3 py-2"
              >
                <Text style={cardTitleStyle}>Close</Text>
              </Pressable>
            </View>
            {calculatorVisible ? (
              <ScrollView keyboardShouldPersistTaps="handled">
                <CalorieTargetCalculator
                  embedded
                  showCalculateButton
                  draft={popupDraft}
                  onDraftChange={setPopupDraft}
                  onApply={applyCalculatorResult}
                />
              </ScrollView>
            ) : null}
          </View>
        </ModalKeyboardView>
      </Modal>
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
          description="Increase today's target when synced calories exceed your goal-excluded target."
          value={preferences.increaseTargetForPositiveExercise}
          onValueChange={(enabled) => {
            setIncreaseTargetForPositiveExercise(enabled);
            refreshAndroidCalorieWidget();
          }}
          isDark={isDark}
          accessibilityLabel="Increase calorie target for positive exercise offsets"
        />
        <SettingsToggleRow
          label="Reduce target for negative exercise offsets"
          description="Reduce today's target when synced calories are below your goal-excluded target."
          value={preferences.reduceTargetForNegativeExercise}
          onValueChange={(enabled) => {
            setReduceTargetForNegativeExercise(enabled);
            refreshAndroidCalorieWidget();
          }}
          isDark={isDark}
          accessibilityLabel="Reduce calorie target for negative exercise offsets"
          isLast
        />
      </View>
    </>
  );
}
