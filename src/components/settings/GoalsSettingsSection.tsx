import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { CalorieTargetCalculator } from '@/components/CalorieTargetCalculator';
import {
  convertEnergyInputValue,
  energyUnitLabel,
  formatEnergyInputValue,
  preferredEnergyInputToKcal,
  usePreferencesStore,
} from '@/stores/preferencesStore';
import { useTargetsStore } from '@/stores/targetsStore';
import type { MacroTargetMode, Target } from '@/types';
import type { TargetCalculatorResult } from '@/utils/calorieTargets';
import { localDateString } from '@/utils/date';
import { SettingsToggleRow } from './SettingsToggleRow';
import {
  changedGoalFields,
  formatGoalSaveFeedback,
  generateId,
  macroTargetInputsForTarget,
  parseOptionalMacroTarget,
  parseRequiredMacroPercent,
} from './settingsUtils';

interface GoalsSettingsSectionProps {
  isDark: boolean;
  cardStyle: { backgroundColor: string; borderColor: string };
  cardTitleStyle: { color: string };
  inputStyle: { backgroundColor: string; color: string };
  labelStyle: { color: string };
  sectionTitleStyle: { color: string };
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
  const targetInputDraft = useTargetsStore((state) => state.targetInputDraft);
  const setTargetInputDraft = useTargetsStore((state) => state.setTargetInputDraft);
  const clearTargetInputDraft = useTargetsStore((state) => state.clearTargetInputDraft);
  const [macroTargetModeOverride, setMacroTargetModeOverride] = useState<MacroTargetMode | null>(
    null
  );
  const [proteinTargetOverride, setProteinTargetOverride] = useState<string | null>(null);
  const [carbsTargetOverride, setCarbsTargetOverride] = useState<string | null>(null);
  const [fatTargetOverride, setFatTargetOverride] = useState<string | null>(null);
  const [calculatorOpen, setCalculatorOpen] = useState(false);
  const [targetSaveMessage, setTargetSaveMessage] = useState<string | null>(null);

  useEffect(() => {
    loadCurrentTarget(localDateString());
  }, [loadCurrentTarget]);

  const inputValue = targetInputDraft
    ? convertEnergyInputValue(targetInputDraft.value, targetInputDraft.units, preferences.units)
    : currentTarget
      ? formatEnergyInputValue(currentTarget.calories, preferences.units)
      : '';
  const macroTargetMode = macroTargetModeOverride ?? currentTarget?.macroTargetMode ?? 'grams';
  const currentMacroTargetInputs = macroTargetInputsForTarget(currentTarget, macroTargetMode);
  const proteinInputValue = proteinTargetOverride ?? currentMacroTargetInputs.protein;
  const carbsInputValue = carbsTargetOverride ?? currentMacroTargetInputs.carbs;
  const fatInputValue = fatTargetOverride ?? currentMacroTargetInputs.fat;

  function handleMacroTargetModeChange(mode: MacroTargetMode) {
    setMacroTargetModeOverride(mode);
    setProteinTargetOverride(null);
    setCarbsTargetOverride(null);
    setFatTargetOverride(null);
  }

  function getMacroTargetValues(): Pick<
    Target,
    | 'macroTargetMode'
    | 'proteinG'
    | 'carbsG'
    | 'fatG'
    | 'proteinPercent'
    | 'carbsPercent'
    | 'fatPercent'
  > | null {
    if (macroTargetMode === 'percentage') {
      const proteinPercent = parseRequiredMacroPercent(proteinInputValue);
      const carbsPercent = parseRequiredMacroPercent(carbsInputValue);
      const fatPercent = parseRequiredMacroPercent(fatInputValue);
      const totalPercent = (proteinPercent ?? 0) + (carbsPercent ?? 0) + (fatPercent ?? 0);

      if (
        proteinPercent === undefined ||
        carbsPercent === undefined ||
        fatPercent === undefined ||
        Math.round(totalPercent * 10) / 10 !== 100
      ) {
        Alert.alert('Invalid value', 'Macro percentages must be greater than 0 and sum to 100.');
        return null;
      }

      return {
        macroTargetMode,
        proteinG: null,
        carbsG: null,
        fatG: null,
        proteinPercent,
        carbsPercent,
        fatPercent,
      };
    }

    const proteinG = parseOptionalMacroTarget(proteinInputValue);
    const carbsG = parseOptionalMacroTarget(carbsInputValue);
    const fatG = parseOptionalMacroTarget(fatInputValue);
    if (proteinG === undefined || carbsG === undefined || fatG === undefined) {
      Alert.alert('Invalid value', 'Macro targets must be empty or greater than 0.');
      return null;
    }

    return {
      macroTargetMode,
      proteinG,
      carbsG,
      fatG,
      proteinPercent: null,
      carbsPercent: null,
      fatPercent: null,
    };
  }

  function resetOverrides() {
    clearTargetInputDraft();
    setMacroTargetModeOverride(null);
    setProteinTargetOverride(null);
    setCarbsTargetOverride(null);
    setFatTargetOverride(null);
  }

  function persistTarget(target: Target) {
    const saveMessage = formatGoalSaveFeedback(changedGoalFields(currentTarget, target));
    saveTarget(target);
    resetOverrides();
    setTargetSaveMessage(saveMessage);
  }

  function handleSaveTarget() {
    const enteredEnergy = Number(inputValue.trim());
    const calories = Math.round(preferredEnergyInputToKcal(enteredEnergy, preferences.units));
    if (isNaN(calories) || calories <= 0) {
      Alert.alert('Invalid value', 'Please enter a valid calorie target greater than 0.');
      return;
    }
    const macroTargets = getMacroTargetValues();
    if (!macroTargets) return;
    persistTarget({
      id: generateId(),
      calories,
      ...macroTargets,
      effectiveFrom: localDateString(),
    });
  }

  function handleApplyCalculatedTarget(calculatorResult: TargetCalculatorResult) {
    const macroTargets = getMacroTargetValues();
    if (!macroTargets) return;
    persistTarget({
      id: generateId(),
      calories: calculatorResult.targetCalories,
      maintenanceCalories: calculatorResult.tdee,
      ...macroTargets,
      effectiveFrom: localDateString(),
    });
    setCalculatorOpen(false);
  }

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
          Daily calorie target ({energyUnitLabel(preferences.units)})
        </Text>
        <Text className="text-xs text-gray-400 mb-3">
          Used to show your progress toward your goal on the home screen.
        </Text>
        <TextInput
          className="rounded-xl px-4 py-3"
          style={inputStyle}
          placeholder={preferences.units === 'metric' ? 'e.g. 8368' : 'e.g. 2000'}
          placeholderTextColor="#9ca3af"
          value={inputValue}
          onChangeText={(value) => setTargetInputDraft({ value, units: preferences.units })}
          keyboardType="numeric"
          returnKeyType="done"
          onSubmitEditing={handleSaveTarget}
          accessibilityLabel={`Daily calorie target input (${energyUnitLabel(preferences.units)})`}
        />
        <Text className="text-sm font-medium mt-4 mb-2" style={labelStyle}>
          Macro targets (optional)
        </Text>
        <View className="flex-row rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden mb-3">
          {(['grams', 'percentage'] as const).map((mode) => {
            const selected = macroTargetMode === mode;
            return (
              <Pressable
                key={mode}
                onPress={() => handleMacroTargetModeChange(mode)}
                className={`flex-1 py-2 ${selected ? 'bg-emerald-500' : 'bg-gray-50 dark:bg-gray-900'}`}
                accessibilityRole="button"
                accessibilityLabel={`Use macro targets in ${mode}`}
              >
                <Text
                  className={`text-center text-sm font-semibold ${selected ? 'text-white' : 'text-gray-600 dark:text-gray-300'}`}
                >
                  {mode === 'grams' ? 'Grams' : 'Percent'}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View className="flex-row">
          {[
            ['Protein', proteinInputValue, setProteinTargetOverride],
            ['Carbs', carbsInputValue, setCarbsTargetOverride],
            ['Fat', fatInputValue, setFatTargetOverride],
          ].map(([label, value, onChangeText], index) => (
            <View
              key={label as string}
              className={`flex-1 ${index === 0 ? 'mr-1' : index === 1 ? 'mx-1' : 'ml-1'}`}
            >
              <Text className="text-xs text-gray-400 mb-1">
                {label as string} ({macroTargetMode === 'grams' ? 'g' : '%'})
              </Text>
              <TextInput
                className="rounded-xl px-3 py-3"
                style={inputStyle}
                placeholder={
                  macroTargetMode === 'grams'
                    ? index === 0
                      ? 'e.g. 150'
                      : index === 1
                        ? 'e.g. 200'
                        : 'e.g. 67'
                    : index === 0
                      ? 'e.g. 30'
                      : index === 1
                        ? 'e.g. 40'
                        : 'e.g. 30'
                }
                placeholderTextColor="#9ca3af"
                value={value as string}
                onChangeText={onChangeText as (value: string) => void}
                keyboardType="numeric"
                returnKeyType="done"
                onSubmitEditing={handleSaveTarget}
                accessibilityLabel={`${label as string} target input`}
              />
            </View>
          ))}
        </View>
        <View className="mt-4 border-t border-gray-100 dark:border-gray-700">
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
          className="bg-emerald-500 rounded-xl px-5 py-3 mt-4"
          accessibilityRole="button"
          accessibilityLabel="Save"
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
        {calculatorOpen && (
          <View className="mt-4 border-t pt-4" style={{ borderColor: cardStyle.borderColor }}>
            <CalorieTargetCalculator onApply={handleApplyCalculatedTarget} />
          </View>
        )}
      </View>
    </>
  );
}
