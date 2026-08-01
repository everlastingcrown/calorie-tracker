import { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { formatEnergy, formatSignedEnergy, usePreferencesStore } from '@/stores/preferencesStore';
import {
  calculateGoalTargetCalories,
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

const ACTIVITY_OPTIONS: Array<{ value: TargetCalculatorActivity; label: string }> = [
  { value: 'sedentary', label: 'Sedentary' },
  { value: 'light', label: 'Light' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'active', label: 'Active' },
  { value: 'very_active', label: 'Very active' },
];

const GOAL_OPTIONS: Array<{ value: TargetCalculatorGoal; label: string }> = [
  { value: 'maintain', label: 'Maintain' },
  { value: 'lose', label: 'Lose' },
  { value: 'gain', label: 'Gain' },
];

interface CalorieTargetCalculatorProps {
  onResultChange?: (result: TargetCalculatorResult | null) => void;
  onApply?: (result: TargetCalculatorResult) => void;
  resultHint?: string;
}

function parsePositiveNumber(value: string): number | null {
  const parsed = Number.parseFloat(value.trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function CalorieTargetCalculator({
  onResultChange,
  onApply,
  resultHint,
}: CalorieTargetCalculatorProps) {
  const { isDark } = useResolvedTheme();
  const preferences = usePreferencesStore((state) => state.preferences);
  const usesMetricBodyUnits = preferences.measurementSystem === 'metric';
  const [weight, setWeight] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [heightFt, setHeightFt] = useState('');
  const [heightIn, setHeightIn] = useState('');
  const [age, setAge] = useState('');
  const [weeklyRate, setWeeklyRate] = useState('0.5');
  const [sex, setSex] = useState<TargetCalculatorSex>('female');
  const [activity, setActivity] = useState<TargetCalculatorActivity>('moderate');
  const [goal, setGoal] = useState<TargetCalculatorGoal>('maintain');
  const [result, setResult] = useState<TargetCalculatorResult | null>(null);

  const inputStyle = {
    color: isDark ? '#f9fafb' : '#111827',
    borderColor: isDark ? '#374151' : '#d1d5db',
    backgroundColor: isDark ? '#111827' : '#f9fafb',
  };
  const labelColor = isDark ? '#d1d5db' : '#4b5563';
  const mutedColor = isDark ? '#9ca3af' : '#6b7280';

  function clearResult() {
    setResult(null);
    onResultChange?.(null);
  }

  function updateInput(setValue: (value: string) => void, value: string) {
    setValue(value);
    clearResult();
  }

  function selectGoal(nextGoal: TargetCalculatorGoal) {
    setGoal(nextGoal);
    clearResult();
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
      parsedAge < 13 ||
      parsedAge > 120 ||
      (goal !== 'maintain' && !parsedRate)
    ) {
      Alert.alert(
        'Invalid calculator values',
        `Enter a valid weight and height, an age between 13 and 120${
          goal === 'maintain' ? '.' : ', and a weekly rate greater than 0.'
        }`
      );
      return;
    }

    const nextResult = calculateGoalTargetCalories({
      weightKg: usesMetricBodyUnits ? parsedWeight : poundsToKg(parsedWeight),
      heightCm: calculatedHeightCm,
      age: parsedAge,
      sex,
      activity,
      goal,
      rateKgPerWeek:
        goal === 'maintain' ? 0 : usesMetricBodyUnits ? parsedRate! : poundsToKg(parsedRate!),
    });
    setResult(nextResult);
    onResultChange?.(nextResult);
  }

  return (
    <View>
      <Text className="text-sm font-semibold mb-1" style={{ color: labelColor }}>
        Target calorie calculator
      </Text>
      <Text className="text-xs mb-3" style={{ color: mutedColor }}>
        Uses Mifflin-St Jeor to estimate maintenance calories.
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
            onChangeText={(value) => updateInput(setWeight, value)}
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
            onChangeText={(value) => updateInput(setAge, value)}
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
            onChangeText={(value) => updateInput(setHeightCm, value)}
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
              onChangeText={(value) => updateInput(setHeightFt, value)}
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
              onChangeText={(value) => updateInput(setHeightIn, value)}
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
              setSex(option.value);
              clearResult();
            }}
            className={`flex-1 rounded-xl border px-3 py-2 ${option.value === 'male' ? 'mr-1' : 'ml-1'}`}
            style={{
              backgroundColor: sex === option.value ? '#10b981' : inputStyle.backgroundColor,
              borderColor: sex === option.value ? '#10b981' : inputStyle.borderColor,
            }}
            accessibilityRole="button"
            accessibilityLabel={`Calculator sex ${option.label}`}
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
      <Text className="text-xs mb-1" style={{ color: mutedColor }}>
        Activity level
      </Text>
      <View className="flex-row flex-wrap mb-2">
        {ACTIVITY_OPTIONS.map((option) => (
          <Pressable
            key={option.value}
            onPress={() => {
              setActivity(option.value);
              clearResult();
            }}
            className="rounded-xl border px-3 py-2 mr-2 mb-2"
            style={{
              backgroundColor: activity === option.value ? '#10b981' : inputStyle.backgroundColor,
              borderColor: activity === option.value ? '#10b981' : inputStyle.borderColor,
            }}
            accessibilityRole="button"
            accessibilityLabel={`Calculator activity ${option.label}`}
          >
            <Text
              className="font-semibold"
              style={{ color: activity === option.value ? '#ffffff' : inputStyle.color }}
            >
              {option.label}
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
            onChangeText={(value) => updateInput(setWeeklyRate, value)}
            keyboardType="numeric"
            accessibilityLabel="Calculator weekly rate input"
          />
        </View>
      ) : null}
      <Pressable
        onPress={calculate}
        className="bg-emerald-500 rounded-xl px-4 py-3"
        accessibilityRole="button"
        accessibilityLabel="Calculate target calories"
      >
        <Text className="text-white font-semibold text-center">Calculate</Text>
      </Pressable>
      {result ? (
        <View className="mt-3 rounded-xl border px-3 py-3" style={inputStyle}>
          <Text className="text-sm font-semibold mb-1" style={{ color: inputStyle.color }}>
            Recommended target: {formatEnergy(result.targetCalories, preferences.units)}/day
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
          {onApply ? (
            <Pressable
              onPress={() => onApply(result)}
              className="bg-emerald-500 rounded-xl px-4 py-3 mt-3"
              accessibilityRole="button"
              accessibilityLabel="Apply calculated target"
            >
              <Text className="text-white font-semibold text-center">Apply to target</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
