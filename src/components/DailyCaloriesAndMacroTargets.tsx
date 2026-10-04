/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation, usePreventRemove, type NavigationAction } from '@react-navigation/native';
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
  calculateSafeGoalTargetCalories,
  inchesToCm,
  isCalorieTargetInRange,
  type TargetCalculatorResult,
} from '@/utils/calorieTargets';
import { CALORIE_TARGET_CALCULATOR_DISCLAIMER_TEXT } from '@/utils/calorieTargetDisclaimer';
import { localDateString } from '@/utils/date';
import { saveUnifiedTarget } from '@/utils/saveUnifiedTarget';
import { finalMacroGrams, finalTargetCalories } from '@/utils/finalMacros';
import { getMaximumWeightChangeRateKgPerWeek, poundsToKg } from '@/utils/calorieTargets';
import { adjustUnlockedMacros, isMacroPercentageSplitValid } from '@/utils/macroProfiles';
import {
  changedGoalFields,
  formatGoalSaveFeedback,
  generateId,
  hasPendingGoalChanges,
} from '@/components/settings/settingsUtils';

export interface DailyCaloriesAndMacroTargetsProps {
  onSaved?: (target: Target) => void;
  skipRequest?: number;
  onSkip?: () => void;
  onboarding?: boolean;
  calorieAccessibilityLabel?: string;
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

function optionalNonnegative(value: string): number | null | undefined {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

export function DailyCaloriesAndMacroTargets({
  onSaved,
  skipRequest = 0,
  onSkip,
  onboarding = false,
  calorieAccessibilityLabel,
  cardStyle,
  cardTitleStyle,
  inputStyle,
  labelStyle,
  sectionTitleStyle,
}: DailyCaloriesAndMacroTargetsProps) {
  const preferences = usePreferencesStore((state) => state.preferences);
  const savedTarget = useTargetsStore((state) => state.currentTarget);
  const currentTarget = onboarding ? null : savedTarget;
  const loadCurrentTarget = useTargetsStore((state) => state.loadCurrentTarget);
  const profileBodyWeightKg = useUserProfileStore((state) => state.profile?.bodyWeightKg ?? null);
  const loadProfile = useUserProfileStore((state) => state.loadProfile);
  const setProfileBodyWeightKg = useUserProfileStore((state) => state.setBodyWeightKg);
  const disclaimerAccepted = useCalorieTargetCalculatorStore((state) => state.disclaimerAccepted);
  const acceptDisclaimer = useCalorieTargetCalculatorStore((state) => state.acceptDisclaimer);
  const storedCalculatorDraft = useCalorieTargetCalculatorStore((state) => state.draft);
  const loadCalculatorDraft = useCalorieTargetCalculatorStore((state) => state.loadDraft);
  const saveCalculatorDraft = useCalorieTargetCalculatorStore((state) => state.saveDraftNow);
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
    formatEnergyInputValue(2000, preferences.units),
    null,
    (value) => String(preferredEnergyInputToKcal(Number(value), preferences.units)),
    (value) => formatEnergyInputValue(Number(value), preferences.units),
    (value) => setTargetInputDraft({ value, units: preferences.units }),
    profileBodyWeightKg,
    (value) =>
      setCalculatorDraft((draft) => ({ ...draft, metric: { ...draft.metric, weight: value } }))
  );
  const [targetSaveMessage, setTargetSaveMessage] = useState<string | null>(null);
  const navigation = useNavigation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [allowLeave, setAllowLeave] = useState(false);
  const pendingAction = useRef<NavigationAction | null>(null);
  const pendingSkip = useRef(false);
  const previousSkipRequest = useRef(skipRequest);
  const [pendingTarget, setPendingTarget] = useState<Target | null>(null);
  const [disclaimerVisible, setDisclaimerVisible] = useState(false);

  function closeDisclaimer() {
    setPendingTarget(null);
    setDisclaimerVisible(false);
  }
  const isDirty =
    editor.isDirty || JSON.stringify(calculatorDraft) !== JSON.stringify(openedCalculatorDraft);

  usePreventRemove(isDirty && !allowLeave, ({ data }) => {
    pendingAction.current = data.action;
    setConfirmOpen(true);
  });

  useEffect(() => {
    if (Platform.OS !== 'web' || !isDirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    if (skipRequest === previousSkipRequest.current) return;
    previousSkipRequest.current = skipRequest;
    if (!isDirty) onSkip?.();
    else {
      pendingSkip.current = true;
      setConfirmOpen(true);
    }
  }, [skipRequest, isDirty, onSkip]);

  useEffect(() => {
    if (!allowLeave || !pendingAction.current) return;
    const action = pendingAction.current;
    pendingAction.current = null;
    navigation.dispatch(action);
  }, [allowLeave, navigation]);

  function discardChanges() {
    const action = pendingAction.current;
    const skip = pendingSkip.current;
    pendingSkip.current = false;
    setConfirmOpen(false);
    clearTargetInputDraft();
    if (skip) onSkip?.();
    else if (action) setAllowLeave(true);
  }

  function keepEditing() {
    pendingAction.current = null;
    pendingSkip.current = false;
    setConfirmOpen(false);
  }
  const baseCalories = Math.round(
    preferredEnergyInputToKcal(Number(editor.calories.trim()), preferences.units)
  );
  const bmrMeasurements = calculatorDraft[preferences.measurementSystem];
  const bmrWeight = Number(bmrMeasurements.weight);
  const bmrHeight =
    preferences.measurementSystem === 'metric'
      ? Number(bmrMeasurements.heightCm)
      : inchesToCm(Number(bmrMeasurements.heightFt) * 12 + Number(bmrMeasurements.heightIn));
  const bmrAge = Number(calculatorDraft.age);
  const bmrResult =
    bmrMeasurements.weight.trim() &&
    calculatorDraft.age.trim() &&
    bmrHeight > 0 &&
    Number.isFinite(bmrWeight) &&
    bmrWeight > 0
      ? calculateSafeGoalTargetCalories({
          weightKg: preferences.measurementSystem === 'metric' ? bmrWeight : poundsToKg(bmrWeight),
          heightCm: bmrHeight,
          age: bmrAge,
          sex: calculatorDraft.sex,
          activity: 'none',
          goal: 'maintain',
          rateKgPerWeek: 0,
        }).result
      : null;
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
  const bodyweightAdjustment =
    editor.approach === 'bodyweight'
      ? adjustUnlockedMacros(editor.macros, parsedTargetCalories, editor.macroLocks)
      : null;
  const targetIsValid =
    editor.calories.trim() !== '' && isCalorieTargetInRange(parsedTargetCalories);
  const macroValidationMessage =
    bodyweightAdjustment?.error ??
    (editor.approach === 'percentage' && !isMacroPercentageSplitValid(editor.percentages)
      ? 'Macro percentages must each be greater than 0 and total 100%.'
      : null);
  const safeTargetRange = `${formatEnergy(CALORIE_TARGET_GUARDRAILS.minimumTargetCalories, preferences.units)} to ${formatEnergy(CALORIE_TARGET_GUARDRAILS.maximumTargetCalories, preferences.units)}`;
  const targetValidationMessage = targetIsValid
    ? null
    : editor.calories.trim() !== '' && Number.isFinite(parsedTargetCalories)
      ? `Adjusted target: ${formatEnergy(parsedTargetCalories, preferences.units)}/day. Safe range: ${safeTargetRange}/day. Adjust your daily calorie target, activity level, or goal.`
      : `Enter a daily calorie target from ${safeTargetRange}.`;

  useEffect(() => {
    if (!onboarding) loadCurrentTarget(localDateString());
    loadProfile();
    loadCalculatorDraft();
  }, [onboarding, loadCurrentTarget, loadProfile, loadCalculatorDraft]);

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
    if (bodyweightAdjustment?.error) {
      if (showValidation) Alert.alert('Invalid settings', bodyweightAdjustment.error);
      return null;
    }
    const macroInputs = bodyweightAdjustment?.macros ?? editor.macros;
    const proteinG = editor.approach === 'none' ? null : optionalNonnegative(macroInputs.protein);
    const carbsG = editor.approach === 'none' ? null : optionalNonnegative(macroInputs.carbs);
    const fatG = editor.approach === 'none' ? null : optionalNonnegative(macroInputs.fat);
    if (proteinG === undefined || carbsG === undefined || fatG === undefined) {
      if (showValidation)
        Alert.alert('Invalid value', 'Macro targets must be empty or at least 0.');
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
      macroEditorState:
        editor.approach === 'bodyweight'
          ? {
              locks: editor.macroLocks,
              lockedInputs: editor.lockedBodyweightMacros,
              chosenGrams: editor.macros,
            }
          : null,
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
    editor.markSaved();
    clearTargetInputDraft();
    setOpenedCalculatorDraft(calculatorDraft);
    setTargetSaveMessage(onboarding ? null : saveMessage);
    onSaved?.(target);
  }

  function handleSaveTarget() {
    const target = targetFromEditor();
    if (!target) return;
    const targetToSave = {
      ...target,
      maintenanceCalories: calculatedResult?.tdee ?? currentTarget?.maintenanceCalories ?? null,
      goalAdjustmentCalories: finalCalculation.goalAdjustmentCalories,
    };
    if (!disclaimerAccepted) {
      Keyboard.dismiss();
      setPendingTarget(targetToSave);
      return;
    }
    persistTarget(targetToSave);
  }

  function acceptAndSave() {
    if (!pendingTarget) return;
    try {
      acceptDisclaimer();
    } catch {
      Alert.alert('Unable to save', 'Could not record disclaimer acceptance. Please try again.');
      return;
    }
    persistTarget(pendingTarget);
    setPendingTarget(null);
  }

  function handleReset() {
    const displayValue = currentTarget
      ? formatEnergyInputValue(
          currentTarget.baseCalories ?? currentTarget.calories,
          preferences.units
        )
      : formatEnergyInputValue(2000, preferences.units);
    editor.reset(displayValue, currentTarget, profileBodyWeightKg);
    setCalculatorDraft(openedCalculatorDraft);
    setCalculatedResult(null);
    clearTargetInputDraft();
    setTargetSaveMessage(null);
  }

  function openCalculator() {
    setPopupDraft(calculatorDraft);
    setCalculatorVisible(true);
  }

  function saveCalculatorInputs() {
    setCalculatorDraft(popupDraft);
    setCalculatedResult(null);
    saveCalculatorDraft(popupDraft);
    if (popupDraft.metric.weight.trim()) editor.syncBodyWeight(popupDraft.metric.weight);
    setCalculatorVisible(false);
  }

  function applyBmr() {
    if (!bmrResult) return;
    setCalculatedResult(bmrResult);
    editor.setCalories(formatEnergyInputValue(bmrResult.tdee, preferences.units));
  }

  function applyMacros() {
    if (editor.macroCalories == null) return;
    editor.setCalories(formatEnergyInputValue(editor.macroCalories, preferences.units));
  }

  const draftTarget = targetFromEditor(false);
  const saveDisabled =
    !targetIsValid ||
    !!macroValidationMessage ||
    weeklyRateInvalid ||
    !draftTarget ||
    (!onboarding && !hasPendingGoalChanges(currentTarget, draftTarget));

  return (
    <>
      <Modal
        visible={disclaimerVisible || pendingTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={closeDisclaimer}
      >
        <View className="flex-1 justify-center bg-black/60 px-5">
          <View
            className="rounded-2xl border p-5"
            style={cardStyle}
            accessibilityViewIsModal
            accessibilityLabel="Calorie targets disclaimer"
            testID="calorie-targets-disclaimer-prompt"
          >
            <Text
              accessibilityRole="header"
              className="text-xl font-bold mb-3"
              style={cardTitleStyle}
            >
              {pendingTarget ? 'Before you save your targets' : 'Calorie targets disclaimer'}
            </Text>
            <ScrollView style={{ maxHeight: 360 }}>
              <Text className="text-sm leading-5" style={labelStyle}>
                {CALORIE_TARGET_CALCULATOR_DISCLAIMER_TEXT}
              </Text>
            </ScrollView>
            {disclaimerAccepted ? (
              <Text className="text-xs mt-2" style={labelStyle}>
                Disclaimer accepted
              </Text>
            ) : null}
            {pendingTarget ? (
              <Pressable
                onPress={acceptAndSave}
                accessibilityRole="button"
                accessibilityLabel="Accept calorie targets disclaimer and save"
                className="rounded-xl bg-emerald-600 py-3 items-center mt-5"
              >
                <Text className="text-white font-semibold">
                  I understand and accept — Save targets
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={closeDisclaimer}
              accessibilityRole="button"
              accessibilityLabel={
                pendingTarget ? 'Cancel target save' : 'Close calorie targets disclaimer'
              }
              className="py-3 items-center mt-2"
            >
              <Text style={cardTitleStyle}>{pendingTarget ? 'Cancel' : 'Close'}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
      <Modal visible={confirmOpen} transparent animationType="fade" onRequestClose={keepEditing}>
        <View className="flex-1 justify-center px-6 bg-black/50">
          <View className="rounded-2xl border p-5" style={cardStyle} accessibilityViewIsModal>
            <Text className="text-lg font-semibold" style={cardTitleStyle}>
              Unsaved changes
            </Text>
            <Text className="mt-2 text-base" style={labelStyle}>
              You have unsaved changes. Discard them?
            </Text>
            <View className="mt-5 flex-row justify-end gap-4">
              <Pressable
                onPress={keepEditing}
                accessibilityRole="button"
                accessibilityLabel="Keep editing"
              >
                <Text className="font-semibold text-emerald-600">Keep editing</Text>
              </Pressable>
              <Pressable
                onPress={discardChanges}
                accessibilityRole="button"
                accessibilityLabel="Discard"
              >
                <Text className="font-semibold text-red-600 dark:text-red-400">Discard</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      {!onboarding ? (
        <Text className="text-xs font-semibold uppercase mb-2" style={sectionTitleStyle}>
          Goals
        </Text>
      ) : null}
      <View
        className="rounded-2xl px-4 py-4 mb-4 border"
        style={cardStyle}
        testID={onboarding ? 'onboarding-target-card' : 'settings-target-card'}
      >
        <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
          Daily calorie and macro targets
        </Text>
        <Text className="text-xs text-gray-400 mb-3">
          Choose grams, percentage, bodyweight, or no macro targets.
        </Text>
        <Pressable
          {...(Platform.OS === 'web' ? { href: '#calorie-targets-disclaimer' } : {})}
          onPress={(event) => {
            event?.preventDefault();
            Keyboard.dismiss();
            setDisclaimerVisible(true);
          }}
          accessibilityRole="link"
          accessibilityLabel="Disclaimer"
          accessibilityHint="Opens the calorie targets disclaimer"
          className="self-start mb-4 py-2"
          testID="calorie-targets-disclaimer"
        >
          <Text className="text-sm underline text-emerald-700 dark:text-emerald-400">
            Disclaimer
          </Text>
        </Pressable>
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
          onApplyBmr={applyBmr}
          bmrCalories={bmrResult?.tdee ?? null}
          onApplyMacros={applyMacros}
          macroCalories={editor.macroCalories}
          macroApplyDisabled={
            editor.macroCalories == null ||
            !isCalorieTargetInRange(
              finalTargetCalories(
                editor.macroCalories,
                calculatorDraft.activity,
                calculatorDraft.goal,
                weeklyRateKg
              ).calories
            ) ||
            (editor.approach === 'percentage' && !isMacroPercentageSplitValid(editor.percentages))
          }
          currentCalories={baseCalories}
          calculatorDisabled={!bmrResult}
          onSave={handleSaveTarget}
          onReset={handleReset}
          saveDisabled={saveDisabled}
          energyUnit={energyUnitLabel(preferences.units)}
          calorieAccessibilityLabel={
            calorieAccessibilityLabel ??
            `Daily calorie target input (${energyUnitLabel(preferences.units)})`
          }
          inputStyle={{ ...inputStyle, borderColor: cardStyle.borderColor }}
          labelColor={labelStyle.color}
          calorieValidationMessage={targetValidationMessage}
          macroValidationMessage={macroValidationMessage}
          macroWarningMessage={bodyweightAdjustment?.warning}
          finalCalories={
            editor.calories.trim() && Number.isFinite(parsedTargetCalories)
              ? formatEnergy(parsedTargetCalories, preferences.units)
              : '—'
          }
          finalMacros={draftTarget ? finalMacroGrams(draftTarget) : null}
          adjustment={{
            baseCalories,
            finalCalories: parsedTargetCalories,
            activity: calculatorDraft.activity,
          }}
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
                  baseTargetOnly
                  saveInputsOnly
                  draft={popupDraft}
                  onDraftChange={setPopupDraft}
                  onApply={saveCalculatorInputs}
                />
              </ScrollView>
            ) : null}
          </View>
        </ModalKeyboardView>
      </Modal>
    </>
  );
}
