/* eslint-disable react-hooks/set-state-in-effect */
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { formatEnergy, formatSignedEnergy, usePreferencesStore } from '@/stores/preferencesStore';
import { useUserProfileStore } from '@/stores/userProfileStore';
import {
  createEmptyCalorieTargetCalculatorDraft,
  useCalorieTargetCalculatorStore,
  type CalorieTargetCalculatorDraft,
  type CalculatorMeasurementDraft,
} from '@/stores/calorieTargetCalculatorStore';
import {
  calculateSafeGoalTargetCalories,
  calorieTargetMeasurementCopy,
  CALORIE_TARGET_GUARDRAILS,
  clampTargetCalculatorWeightKg,
  inchesToCm,
  poundsToKg,
  type TargetCalculatorActivity,
  type TargetCalculatorGoal,
  type TargetCalculatorResult,
  type TargetCalculatorSex,
} from '@/utils/calorieTargets';

const SEX_OPTIONS: Array<{ value: TargetCalculatorSex; label: string }> = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
];

const ACTIVITY_OPTIONS: Array<{
  value: TargetCalculatorActivity;
  label: string;
  description: string;
}> = [
  {
    value: 'light',
    label: 'Light',
    description: 'About 30 min brisk walking or similar exercise 1–3×/week.',
  },
  {
    value: 'moderate',
    label: 'Moderate',
    description: 'About 45 min brisk walking, cycling, or similar exercise 3–5×/week.',
  },
  {
    value: 'active',
    label: 'Active',
    description: 'About 60 min vigorous exercise 5–6×/week or a physical job.',
  },
  {
    value: 'very_active',
    label: 'Very active',
    description: '60+ min hard training daily plus a physical job or twice-daily training.',
  },
];

const GOAL_OPTIONS: Array<{ value: TargetCalculatorGoal; label: string }> = [
  { value: 'maintain', label: 'Maintain' },
  { value: 'lose', label: 'Lose' },
  { value: 'gain', label: 'Gain' },
];

export const CALORIE_TARGET_CALCULATOR_DISCLAIMER_TEXT =
  'This adult calculator provides an estimate, not medical advice or a prescription. Mifflin-St Jeor was derived from people ages 19–78. Age 18 is accepted as the adult boundary but falls outside that sample; adults over 78 are not calculated. It excludes pregnancy or lactation and is not designed for competitive athletes, people with metabolic disease, or anyone with eating-disorder risk. If any of these apply to you, ask a qualified healthcare or sports-nutrition professional for individualized guidance before setting a calorie target.';

interface CalorieTargetCalculatorProps {
  onResultChange?: (result: TargetCalculatorResult | null) => void;
  onApply?: (result: TargetCalculatorResult) => void;
  resultHint?: string;
  draft?: CalorieTargetCalculatorDraft;
  onDraftChange?: (draft: CalorieTargetCalculatorDraft) => void;
  embedded?: boolean;
  showCalculateButton?: boolean;
  baseTargetOnly?: boolean;
  saveInputsOnly?: boolean;
}

function parsePositiveNumber(value: string): number | null {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function CalorieTargetCalculator({
  onResultChange,
  onApply,
  resultHint,
  draft: controlledDraft,
  onDraftChange,
  embedded = false,
  showCalculateButton = false,
  baseTargetOnly = false,
  saveInputsOnly = false,
}: CalorieTargetCalculatorProps) {
  const { isDark } = useResolvedTheme();
  const preferences = usePreferencesStore((state) => state.preferences);
  const usesMetricBodyUnits = preferences.measurementSystem === 'metric';
  const measurementSystem = preferences.measurementSystem;
  const profileBodyWeightKg = useUserProfileStore((state) => state.profile?.bodyWeightKg ?? null);
  const loadProfile = useUserProfileStore((state) => state.loadProfile);
  const setProfileBodyWeightKg = useUserProfileStore((state) => state.setBodyWeightKg);
  const draftHydrated = useCalorieTargetCalculatorStore((state) => state.hydrated);
  const storedDraft = useCalorieTargetCalculatorStore((state) => state.draft);
  const loadDraft = useCalorieTargetCalculatorStore((state) => state.loadDraft);
  const saveDraft = useCalorieTargetCalculatorStore((state) => state.saveDraft);
  const disclaimerAccepted = useCalorieTargetCalculatorStore((state) => state.disclaimerAccepted);
  const acceptDisclaimer = useCalorieTargetCalculatorStore((state) => state.acceptDisclaimer);
  const draft = controlledDraft ?? storedDraft ?? createEmptyCalorieTargetCalculatorDraft();
  const measurements = usesMetricBodyUnits ? draft.metric : draft.imperial;
  const { weight, heightCm, heightFt, heightIn, weeklyRate } = measurements;
  const { age, sex, activity, goal } = draft;
  const [result, setResult] = useState<TargetCalculatorResult | null>(null);
  const [disclaimerVisible, setDisclaimerVisible] = useState(false);

  useEffect(() => {
    if (!embedded) {
      loadDraft();
      loadProfile();
    }
  }, [embedded, loadDraft, loadProfile]);

  useEffect(() => {
    if (embedded || !draftHydrated || profileBodyWeightKg == null) return;
    const profileWeight = usesMetricBodyUnits
      ? String(profileBodyWeightKg)
      : String(Number((profileBodyWeightKg * 2.2046226218).toFixed(2)));
    if (measurements.weight === profileWeight) return;
    const system = usesMetricBodyUnits ? 'metric' : 'imperial';
    saveDraft({ ...draft, [system]: { ...measurements, weight: profileWeight } });
  }, [
    draft,
    draftHydrated,
    embedded,
    measurements,
    profileBodyWeightKg,
    saveDraft,
    usesMetricBodyUnits,
  ]);

  const inputStyle = {
    color: isDark ? '#f9fafb' : '#111827',
    borderColor: isDark ? '#374151' : '#d1d5db',
    backgroundColor: isDark ? '#111827' : '#f9fafb',
  };
  const labelColor = isDark ? '#d1d5db' : '#4b5563';
  const mutedColor = isDark ? '#9ca3af' : '#6b7280';

  useEffect(() => {
    if (!embedded) return;
    const parsedWeight = parsePositiveNumber(weight);
    const parsedAge = parsePositiveNumber(age);
    const parsedRate = parsePositiveNumber(weeklyRate);
    const calculatedHeightCm = usesMetricBodyUnits
      ? parsePositiveNumber(heightCm)
      : inchesToCm(Number(heightFt || 0) * 12 + Number(heightIn || 0));
    const next =
      parsedWeight &&
      parsedAge &&
      calculatedHeightCm &&
      (baseTargetOnly || goal === 'maintain' || parsedRate)
        ? calculateSafeGoalTargetCalories({
            weightKg: usesMetricBodyUnits ? parsedWeight : poundsToKg(parsedWeight),
            heightCm: calculatedHeightCm,
            age: parsedAge,
            sex,
            activity: baseTargetOnly ? 'none' : activity,
            goal: baseTargetOnly ? 'maintain' : goal,
            rateKgPerWeek:
              baseTargetOnly || goal === 'maintain'
                ? 0
                : usesMetricBodyUnits
                  ? parsedRate!
                  : poundsToKg(parsedRate!),
          }).result
        : null;
    setResult(next);
    onResultChange?.(next);
    // Recalculate only when calculator inputs change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    embedded,
    weight,
    age,
    weeklyRate,
    heightCm,
    heightFt,
    heightIn,
    usesMetricBodyUnits,
    sex,
    activity,
    goal,
    baseTargetOnly,
  ]);

  function clearResult() {
    setResult(null);
    onResultChange?.(null);
  }

  function updateDraft(nextDraft: CalorieTargetCalculatorDraft) {
    if (onDraftChange) onDraftChange(nextDraft);
    else saveDraft(nextDraft);
    clearResult();
  }

  function updateInput(field: keyof CalculatorMeasurementDraft, value: string) {
    const system = usesMetricBodyUnits ? 'metric' : 'imperial';
    updateDraft({ ...draft, [system]: { ...measurements, [field]: value } });
    if (field !== 'weight' || embedded) return;
    const parsed = parsePositiveNumber(value);
    if (!value.trim()) {
      setProfileBodyWeightKg(null, measurementSystem);
    } else if (parsed) {
      setProfileBodyWeightKg(usesMetricBodyUnits ? parsed : poundsToKg(parsed), measurementSystem);
    }
  }

  function updateCommonInput<Field extends 'age' | 'sex' | 'activity' | 'goal'>(
    field: Field,
    value: CalorieTargetCalculatorDraft[Field]
  ) {
    updateDraft({ ...draft, [field]: value });
  }

  function selectGoal(nextGoal: TargetCalculatorGoal) {
    updateCommonInput('goal', nextGoal);
  }

  function calculate() {
    const parsedWeight = parsePositiveNumber(weight);
    const parsedAge = parsePositiveNumber(age);
    const parsedRate = parsePositiveNumber(weeklyRate);
    const parsedHeightCm = parsePositiveNumber(heightCm);
    const parsedHeightFt = Number.parseFloat(heightFt.trim() || '0');
    const parsedHeightIn = Number.parseFloat(heightIn.trim() || '0');
    const calculatedHeightCm = usesMetricBodyUnits
      ? parsedHeightCm
      : Number.isFinite(parsedHeightFt) &&
          Number.isFinite(parsedHeightIn) &&
          parsedHeightFt >= 0 &&
          parsedHeightIn >= 0
        ? inchesToCm(parsedHeightFt * 12 + parsedHeightIn)
        : null;

    if (
      !parsedWeight ||
      !calculatedHeightCm ||
      !parsedAge ||
      (!baseTargetOnly && goal !== 'maintain' && !parsedRate)
    ) {
      Alert.alert(
        'Invalid calculator values',
        `Enter a valid weight and height, a whole-number age between ${CALORIE_TARGET_GUARDRAILS.minimumAge} and ${CALORIE_TARGET_GUARDRAILS.maximumAge}${
          baseTargetOnly || goal === 'maintain' ? '.' : ', and a weekly rate greater than 0.'
        }`
      );
      return;
    }

    const weightKg = usesMetricBodyUnits ? parsedWeight : poundsToKg(parsedWeight);
    const calculateWithWeight = (supportedWeightKg: number) => {
      // The popup returns the baseline TDEE; main-screen controls adjust it afterward.
      const calculation = calculateSafeGoalTargetCalories({
        weightKg: supportedWeightKg,
        heightCm: calculatedHeightCm,
        age: parsedAge,
        sex,
        activity: baseTargetOnly ? 'none' : activity,
        goal: baseTargetOnly ? 'maintain' : goal,
        rateKgPerWeek:
          baseTargetOnly || goal === 'maintain'
            ? 0
            : usesMetricBodyUnits
              ? parsedRate!
              : poundsToKg(parsedRate!),
      });
      if (!calculation.result) {
        const measurementCopy = calorieTargetMeasurementCopy(
          measurementSystem,
          goal === 'gain' ? 'gain' : 'lose'
        );
        const message =
          calculation.error === 'rate_out_of_range'
            ? `Enter a gradual weekly rate of up to ${measurementCopy.gradualRateLimit}.`
            : calculation.error === 'age_out_of_range'
              ? `This calculator only applies to adults ages ${CALORIE_TARGET_GUARDRAILS.minimumAge}–${CALORIE_TARGET_GUARDRAILS.maximumAge}. Mifflin-St Jeor was derived from ages ${CALORIE_TARGET_GUARDRAILS.derivationSampleMinimumAge}–${CALORIE_TARGET_GUARDRAILS.maximumAge}; ask a qualified healthcare professional for guidance outside this range.`
              : calculation.error === 'anthropometric_out_of_range'
                ? `Enter ${measurementCopy.anthropometricRange}, or ask a qualified healthcare professional for guidance.`
                : calculation.error === 'weight_loss_below_healthy_bmi'
                  ? 'A weight-loss target is not shown when BMI is below 18.5. Ask a qualified healthcare professional for individualized guidance.'
                  : calculation.error === 'target_below_minimum'
                    ? `These inputs produce an estimate below ${formatEnergy(CALORIE_TARGET_GUARDRAILS.minimumTargetCalories, preferences.units)}/day, so no target will be shown. Ask a qualified healthcare professional for guidance.`
                    : calculation.error === 'target_above_maximum'
                      ? `These inputs produce an estimate above ${formatEnergy(CALORIE_TARGET_GUARDRAILS.maximumTargetCalories, preferences.units)}/day, so no target will be shown. Ask a qualified healthcare professional for guidance.`
                      : 'These inputs cannot produce a reliable estimate. Check the values or ask a qualified healthcare professional for guidance.';
        Alert.alert('Unable to calculate a safe estimate', message);
        clearResult();
        return;
      }

      const nextResult = calculation.result;
      setResult(nextResult);
      onResultChange?.(nextResult);
      onApply?.(nextResult);
    };

    if (
      weightKg < CALORIE_TARGET_GUARDRAILS.minimumWeightKg ||
      weightKg > CALORIE_TARGET_GUARDRAILS.maximumWeightKg
    ) {
      const clampedWeightKg = clampTargetCalculatorWeightKg(weightKg);
      const clampedDisplayWeight = usesMetricBodyUnits
        ? clampedWeightKg.toString()
        : Number((clampedWeightKg * 2.2046226218).toFixed(2)).toString();
      const supportedRange = usesMetricBodyUnits
        ? `${CALORIE_TARGET_GUARDRAILS.minimumWeightKg}–${CALORIE_TARGET_GUARDRAILS.maximumWeightKg} kg`
        : `${Number((CALORIE_TARGET_GUARDRAILS.minimumWeightKg * 2.2046226218).toFixed(2))}–${Number((CALORIE_TARGET_GUARDRAILS.maximumWeightKg * 2.2046226218).toFixed(2))} lb`;
      Alert.alert(
        'Weight outside supported range',
        `This calculator supports weights from ${supportedRange}. Clamp to ${clampedDisplayWeight} ${usesMetricBodyUnits ? 'kg' : 'lb'} and calculate, or cancel.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: `Clamp to ${clampedDisplayWeight} ${usesMetricBodyUnits ? 'kg' : 'lb'}`,
            onPress: () => {
              updateInput('weight', clampedDisplayWeight);
              calculateWithWeight(clampedWeightKg);
            },
          },
        ]
      );
      return;
    }

    calculateWithWeight(weightKg);
  }

  return (
    <View>
      <View className="flex-row items-center justify-between mb-1">
        <Text className="text-sm font-semibold" style={{ color: labelColor }}>
          Target calorie calculator
        </Text>
        <Pressable
          onPress={() => setDisclaimerVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="View calorie calculator disclaimer"
        >
          <Text className="text-xs font-semibold text-emerald-600">View disclaimer</Text>
        </Pressable>
      </View>
      <Text className="text-xs mb-3" style={{ color: mutedColor }}>
        Uses Mifflin-St Jeor for adults ages 18–78. Its study sample was ages 19–78.
      </Text>
      <View className="flex-row mb-3">
        <View className="flex-1 mr-1">
          <Text className="text-xs mb-1" style={{ color: mutedColor }}>
            Weight ({usesMetricBodyUnits ? 'kg' : 'lb'})
          </Text>
          <TextInput
            className="rounded-xl border px-3 py-3"
            style={inputStyle}
            placeholder={usesMetricBodyUnits ? 'e.g. 80' : 'e.g. 180'}
            placeholderTextColor="#9ca3af"
            value={weight}
            onChangeText={(value) => updateInput('weight', value)}
            keyboardType="numeric"
            accessibilityLabel="Calculator current weight input"
          />
        </View>
        <View className="flex-1 ml-1">
          <Text className="text-xs mb-1" style={{ color: mutedColor }}>
            Age
          </Text>
          <TextInput
            className="rounded-xl border px-3 py-3"
            style={inputStyle}
            placeholder="e.g. 35"
            placeholderTextColor="#9ca3af"
            value={age}
            onChangeText={(value) => updateCommonInput('age', value)}
            keyboardType="numeric"
            accessibilityLabel="Calculator age input"
          />
        </View>
      </View>
      {usesMetricBodyUnits ? (
        <View className="mb-3">
          <Text className="text-xs mb-1" style={{ color: mutedColor }}>
            Height (cm)
          </Text>
          <TextInput
            className="rounded-xl border px-3 py-3"
            style={inputStyle}
            placeholder="e.g. 180"
            placeholderTextColor="#9ca3af"
            value={heightCm}
            onChangeText={(value) => updateInput('heightCm', value)}
            keyboardType="numeric"
            accessibilityLabel="Calculator height centimeters input"
          />
        </View>
      ) : (
        <View className="flex-row mb-3">
          <View className="flex-1 mr-1">
            <Text className="text-xs mb-1" style={{ color: mutedColor }}>
              Height (ft)
            </Text>
            <TextInput
              className="rounded-xl border px-3 py-3"
              style={inputStyle}
              placeholder="e.g. 5"
              placeholderTextColor="#9ca3af"
              value={heightFt}
              onChangeText={(value) => updateInput('heightFt', value)}
              keyboardType="numeric"
              accessibilityLabel="Calculator height feet input"
            />
          </View>
          <View className="flex-1 ml-1">
            <Text className="text-xs mb-1" style={{ color: mutedColor }}>
              Height (in)
            </Text>
            <TextInput
              className="rounded-xl border px-3 py-3"
              style={inputStyle}
              placeholder="e.g. 10"
              placeholderTextColor="#9ca3af"
              value={heightIn}
              onChangeText={(value) => updateInput('heightIn', value)}
              keyboardType="numeric"
              accessibilityLabel="Calculator height inches input"
            />
          </View>
        </View>
      )}
      <Text className="text-xs mb-1" style={{ color: mutedColor }}>
        Sex used by the equation
      </Text>
      <View className="flex-row mb-3">
        {SEX_OPTIONS.map((option) => (
          <Pressable
            key={option.value}
            onPress={() => {
              updateCommonInput('sex', option.value);
            }}
            className={`flex-1 rounded-xl border px-3 py-2 ${option.value === 'male' ? 'mr-1' : 'ml-1'}`}
            style={{
              backgroundColor: sex === option.value ? '#10b981' : inputStyle.backgroundColor,
              borderColor: sex === option.value ? '#10b981' : inputStyle.borderColor,
            }}
            accessibilityRole="button"
            accessibilityLabel={`Calculator sex ${option.label}`}
            accessibilityState={{ selected: sex === option.value }}
          >
            <Text
              className="font-semibold text-center"
              style={{ color: sex === option.value ? '#ffffff' : inputStyle.color }}
            >
              {option.label}
            </Text>
          </Pressable>
        ))}
      </View>
      {!baseTargetOnly && (!embedded || showCalculateButton) ? (
        <>
          <Text className="text-xs mb-1" style={{ color: mutedColor }}>
            Activity level
          </Text>
          <Text className="text-xs mb-2" style={{ color: mutedColor }}>
            This choice is the largest source of maintenance-calorie uncertainty.
          </Text>
          <View className="mb-2">
            {ACTIVITY_OPTIONS.map((option) => (
              <Pressable
                key={option.value}
                onPress={() => {
                  updateCommonInput('activity', option.value);
                }}
                className="rounded-xl border px-3 py-2 mb-2"
                style={{
                  backgroundColor:
                    activity === option.value ? '#10b981' : inputStyle.backgroundColor,
                  borderColor: activity === option.value ? '#10b981' : inputStyle.borderColor,
                }}
                accessibilityRole="button"
                accessibilityLabel={`Calculator activity ${option.label}: ${option.description}`}
                accessibilityState={{ selected: activity === option.value }}
              >
                <Text
                  className="font-semibold mb-0.5"
                  style={{ color: activity === option.value ? '#ffffff' : inputStyle.color }}
                >
                  {option.label}
                </Text>
                <Text
                  className="text-xs"
                  style={{ color: activity === option.value ? '#ffffff' : mutedColor }}
                >
                  {option.description}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text className="text-xs mb-1" style={{ color: mutedColor }}>
            Goal
          </Text>
          <View className="flex-row mb-3">
            {GOAL_OPTIONS.map((option, index) => (
              <Pressable
                key={option.value}
                onPress={() => selectGoal(option.value)}
                className={`flex-1 rounded-xl border px-2 py-2 ${index > 0 ? 'ml-2' : ''}`}
                style={{
                  backgroundColor: goal === option.value ? '#10b981' : inputStyle.backgroundColor,
                  borderColor: goal === option.value ? '#10b981' : inputStyle.borderColor,
                }}
                accessibilityRole="button"
                accessibilityLabel={`Calculator goal ${option.label} weight`}
                accessibilityState={{ selected: goal === option.value }}
              >
                <Text
                  className="font-semibold text-center"
                  style={{ color: goal === option.value ? '#ffffff' : inputStyle.color }}
                >
                  {option.label}
                </Text>
              </Pressable>
            ))}
          </View>
          {goal !== 'maintain' ? (
            <View className="mb-3">
              <Text className="text-xs mb-1" style={{ color: mutedColor }}>
                Weekly rate ({usesMetricBodyUnits ? 'kg' : 'lb'}/wk)
              </Text>
              <TextInput
                className="rounded-xl border px-3 py-3"
                style={inputStyle}
                placeholder="e.g. 0.5"
                placeholderTextColor="#9ca3af"
                value={weeklyRate}
                onChangeText={(value) => updateInput('weeklyRate', value)}
                keyboardType="numeric"
                accessibilityLabel="Calculator weekly rate input"
              />
              <Text className="text-xs mt-1" style={{ color: mutedColor }}>
                Gradual limit:{' '}
                {calorieTargetMeasurementCopy(measurementSystem, goal).gradualRateLimit} per week.
              </Text>
              <Text className="text-xs mt-1" style={{ color: mutedColor }}>
                The adjustment uses a static{' '}
                {calorieTargetMeasurementCopy(measurementSystem, goal).adjustmentEstimate} estimate,
                not a long-term weight forecast.
              </Text>
            </View>
          ) : null}
        </>
      ) : null}
      {!embedded || showCalculateButton ? (
        <Pressable
          onPress={calculate}
          className="bg-emerald-500 rounded-xl px-4 py-3"
          accessibilityRole="button"
          accessibilityLabel={saveInputsOnly ? 'Save BMR inputs' : 'Calculate target calories'}
        >
          <Text className="text-white font-semibold text-center">
            {saveInputsOnly ? 'Save' : 'Calculate'}
          </Text>
        </Pressable>
      ) : null}
      {result && !saveInputsOnly ? (
        <View className="mt-3 rounded-xl border px-3 py-3" style={inputStyle}>
          <Text className="text-sm font-semibold mb-1" style={{ color: inputStyle.color }}>
            Estimated daily target: {formatEnergy(result.targetCalories, preferences.units)}/day
          </Text>
          <Text className="text-xs" style={{ color: mutedColor }}>
            BMR {formatEnergy(result.bmr, preferences.units)}/day · Maintenance{' '}
            {formatEnergy(result.tdee, preferences.units)}/day · Adjustment{' '}
            {formatSignedEnergy(result.dailyAdjustment, preferences.units)}/day
          </Text>
          {resultHint ? (
            <Text className="text-xs mt-1" style={{ color: mutedColor }}>
              {resultHint}
            </Text>
          ) : null}
          <Text className="text-xs mt-2" style={{ color: mutedColor }}>
            Maintenance is a starting estimate. Adjust it using your observed intake and weight
            trends. This is not medical advice.
          </Text>
          {result.direction !== 'maintain' ? (
            <Text className="text-xs mt-1" style={{ color: mutedColor }}>
              The{' '}
              {
                calorieTargetMeasurementCopy(
                  measurementSystem,
                  result.direction === 'gain' ? 'gain' : 'lose'
                ).adjustmentEstimate
              }{' '}
              adjustment is a static short-term estimate, not a long-term weight forecast.
            </Text>
          ) : null}
          {Number(age) === CALORIE_TARGET_GUARDRAILS.minimumAge ? (
            <Text className="text-xs mt-1" style={{ color: mutedColor }}>
              Age 18 falls outside the equation's 19–78 study sample. Ask a qualified healthcare
              professional to confirm this estimate.
            </Text>
          ) : null}
        </View>
      ) : null}
      <Modal
        visible={(!embedded && !disclaimerAccepted) || disclaimerVisible}
        transparent
        animationType="fade"
        onRequestClose={disclaimerAccepted ? () => setDisclaimerVisible(false) : undefined}
      >
        <View className="flex-1 justify-center bg-black/60 px-5">
          <View
            className="rounded-2xl border px-5 py-5"
            style={{
              backgroundColor: inputStyle.backgroundColor,
              borderColor: inputStyle.borderColor,
            }}
            accessibilityLabel="Calorie calculator disclaimer"
            accessibilityViewIsModal
            testID="calorie-calculator-disclaimer"
          >
            <Text className="text-xl font-bold mb-3" style={{ color: inputStyle.color }}>
              Before you use the calculator
            </Text>
            <ScrollView style={{ maxHeight: 360 }}>
              <Text className="text-sm leading-5" style={{ color: labelColor }}>
                {CALORIE_TARGET_CALCULATOR_DISCLAIMER_TEXT}
              </Text>
            </ScrollView>
            <Pressable
              onPress={() => {
                if (!disclaimerAccepted) acceptDisclaimer();
                setDisclaimerVisible(false);
              }}
              className="rounded-xl bg-emerald-600 py-3 items-center mt-5"
              accessibilityRole="button"
              accessibilityLabel={
                disclaimerAccepted
                  ? 'Close calorie calculator disclaimer'
                  : 'I understand calorie calculator disclaimer'
              }
            >
              <Text className="text-white font-semibold">
                {disclaimerAccepted ? 'Close' : 'I understand'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
