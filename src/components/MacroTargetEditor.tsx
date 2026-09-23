import { Pressable, Text, TextInput, View } from 'react-native';
import type { MacroTargetEditorState } from '@/hooks/useMacroTargetEditor';
import { MACRO_PROFILE_OPTIONS } from '@/utils/macroProfiles';

interface Props {
  editor: MacroTargetEditorState;
  energyUnit: string;
  calorieAccessibilityLabel: string;
  inputStyle: { backgroundColor: string; color: string; borderColor?: string };
  labelColor: string;
  mutedColor?: string;
  calorieValidationMessage?: string | null;
  macroValidationMessage?: string | null;
}

const APPROACH_OPTIONS = [
  { value: 'grams', label: 'Grams' },
  { value: 'percentage', label: 'Percentage' },
  { value: 'bodyweight', label: 'Bodyweight' },
  { value: 'none', label: 'None' },
] as const;

export function MacroTargetEditor({
  editor,
  energyUnit,
  calorieAccessibilityLabel,
  inputStyle,
  labelColor,
  mutedColor = '#9ca3af',
  calorieValidationMessage,
  macroValidationMessage,
}: Props) {
  const macros =
    editor.approach === 'percentage'
      ? editor.percentageMacros
      : editor.approach === 'bodyweight'
        ? editor.bodyweightMacros
        : editor.macros;

  return (
    <View>
      <Text className="text-sm font-medium" style={{ color: labelColor }}>
        Daily target ({energyUnit})
      </Text>
      <TextInput
        value={editor.calories}
        onChangeText={editor.setCalories}
        keyboardType="numeric"
        className="mt-2 rounded-xl border px-4 py-3 text-lg"
        style={inputStyle}
        accessibilityLabel={calorieAccessibilityLabel}
      />
      {calorieValidationMessage ? (
        <Text
          className="mt-2 text-sm text-red-600 dark:text-red-400"
          accessibilityLiveRegion="polite"
          testID="calorie-target-validation-error"
        >
          {calorieValidationMessage}
        </Text>
      ) : null}

      <View className="mt-4 rounded-xl border border-gray-200 p-3 dark:border-gray-700">
        <Text className="mb-1 text-xs font-semibold uppercase" style={{ color: mutedColor }}>
          Macro approach
        </Text>
        <View className="flex-row -m-0.5" accessibilityLabel="Macro approach picker">
          {APPROACH_OPTIONS.map((option) => {
            const selected = editor.approach === option.value;
            return (
              <Pressable
                key={option.value}
                onPress={() => editor.setApproach(option.value)}
                className={`m-0.5 flex-1 items-center rounded-lg border px-1 py-2 ${
                  selected
                    ? 'bg-emerald-500 border-emerald-500'
                    : 'border-gray-300 dark:border-gray-600'
                }`}
                accessibilityRole="button"
                accessibilityLabel={`Use ${option.label} macro approach`}
                accessibilityState={{ selected }}
              >
                <Text
                  className={`text-xs ${
                    selected ? 'text-white font-semibold' : 'text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {editor.approach === 'none' ? (
          <Text className="mt-2 text-xs" style={{ color: mutedColor }}>
            Macro targets are turned off for this calorie target.
          </Text>
        ) : (
          <>
            <Text
              className="mb-1 mt-3 text-xs font-semibold uppercase"
              style={{ color: mutedColor }}
            >
              Macro profile
            </Text>
            <View className="flex-row flex-wrap -m-0.5" accessibilityLabel="Macro profile picker">
              {MACRO_PROFILE_OPTIONS.map((option) => {
                const selected = editor.profile === option.value;
                return (
                  <Pressable
                    key={option.value}
                    onPress={() => editor.setProfile(option.value)}
                    className={`m-0.5 rounded-lg border px-2 py-1.5 ${
                      selected
                        ? 'bg-emerald-500 border-emerald-500'
                        : 'border-gray-300 dark:border-gray-600'
                    }`}
                    accessibilityRole="button"
                    accessibilityLabel={`Use ${option.label} macro profile`}
                    accessibilityState={{ selected }}
                  >
                    <Text
                      className={`text-xs ${
                        selected ? 'text-white font-semibold' : 'text-gray-600 dark:text-gray-300'
                      }`}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {editor.approach === 'bodyweight' ? (
              <View className="mt-3">
                <Text className="mb-1 text-xs" style={{ color: mutedColor }}>
                  Bodyweight (kg)
                </Text>
                <TextInput
                  className="rounded-xl border px-3 py-2"
                  style={inputStyle}
                  value={editor.bodyWeight}
                  onChangeText={editor.setBodyWeight}
                  keyboardType="decimal-pad"
                  accessibilityLabel="Bodyweight in kilograms"
                />
              </View>
            ) : null}

            <View className="flex-row mt-3">
              {(['protein', 'carbs', 'fat'] as const).map((field, index) => {
                const label = field === 'protein' ? 'Protein' : field === 'carbs' ? 'Carbs' : 'Fat';
                const unit =
                  editor.approach === 'percentage'
                    ? '%'
                    : editor.approach === 'bodyweight'
                      ? editor.profile === 'keto' && field === 'carbs'
                        ? 'g/day'
                        : 'g/kg'
                      : 'g';
                return (
                  <View
                    key={field}
                    className={`flex-1 ${index === 0 ? 'mr-1' : index === 1 ? 'mx-1' : 'ml-1'}`}
                  >
                    <Text className="text-xs mb-1" style={{ color: mutedColor }}>
                      {label} ({unit})
                    </Text>
                    <TextInput
                      className="rounded-xl border px-3 py-2"
                      style={inputStyle}
                      value={macros[field]}
                      onChangeText={(value) => editor.setMacro(field, value)}
                      keyboardType="decimal-pad"
                      editable={
                        !(
                          editor.approach === 'bodyweight' &&
                          editor.profile === 'keto' &&
                          field === 'carbs'
                        )
                      }
                      accessibilityLabel={`${label} target input (${unit})`}
                    />
                  </View>
                );
              })}
            </View>

            {editor.approach === 'percentage' && editor.percentages ? (
              <Text
                className="text-xs mt-2"
                style={{ color: mutedColor }}
                accessibilityLabel="Macro percentage split"
              >
                {editor.percentages.protein}% protein · {editor.percentages.carbs}% carbs ·{' '}
                {editor.percentages.fat}% fat
              </Text>
            ) : editor.approach === 'bodyweight' && editor.bodyWeight ? (
              <Text
                className="text-xs mt-2"
                style={{ color: mutedColor }}
                accessibilityLabel="Calculated macro grams"
              >
                Daily total: {editor.macros.protein || '0'} g protein · {editor.macros.carbs || '0'}{' '}
                g carbs · {editor.macros.fat || '0'} g fat
              </Text>
            ) : null}
            {macroValidationMessage ? (
              <Text
                className="mt-2 text-sm text-red-600 dark:text-red-400"
                accessibilityLiveRegion="polite"
                testID="macro-target-validation-error"
              >
                {macroValidationMessage}
              </Text>
            ) : null}
          </>
        )}
      </View>
    </View>
  );
}
