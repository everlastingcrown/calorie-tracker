import { Text, View } from 'react-native';
import { DailyCaloriesAndMacroTargets } from '@/components/DailyCaloriesAndMacroTargets';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { refreshAndroidCalorieWidget } from '@/services/widget/CalorieWidget';
import { SettingsToggleRow } from './SettingsToggleRow';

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
  return (
    <>
      <DailyCaloriesAndMacroTargets
        cardStyle={cardStyle}
        cardTitleStyle={cardTitleStyle}
        inputStyle={inputStyle}
        labelStyle={labelStyle}
        sectionTitleStyle={sectionTitleStyle}
      />
      <View
        className="rounded-2xl px-4 py-4 mb-4 border"
        style={cardStyle}
        testID="settings-exercise-target-card"
      >
        <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
          Exercise target adjustment
        </Text>
        <Text className="text-xs text-gray-400 mb-1">
          Choose how health integration entries adjust your daily calorie target. Manual exercise
          always counts. Changes apply immediately.
        </Text>
        <SettingsToggleRow
          label="Increase target for positive exercise offsets"
          description="Apply positive offsets from health integration entries only. Turning this off ignores synced increases; manual exercise still counts."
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
          description="Apply negative offsets from health integration entries only when synced burn is below your goal-excluded target. Manual exercise still counts."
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
