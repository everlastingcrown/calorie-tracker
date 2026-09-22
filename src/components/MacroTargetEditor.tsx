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
}

export function MacroTargetEditor({
  editor,
  energyUnit,
  calorieAccessibilityLabel,
  inputStyle,
  labelColor,
  mutedColor = '#9ca3af',
  calorieValidationMessage,
}: Props) {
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

      <Text className="text-sm font-medium mt-5 mb-2" style={{ color: labelColor }}>
        Macro approach
      </Text>
      <View className="flex-row flex-wrap -m-1" accessibilityLabel="Macro approach picker">
        {(
          [
            { value: 'percentage', label: 'Percentage of calories' },
            { value: 'bodyweight', label: 'Bodyweight (g/kg)' },
          ] as const
        ).map((option) => {
          const selected = editor.approach === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => editor.setApproach(option.value)}
              className={`m-1 rounded-lg border px-3 py-2 ${
                selected
                  ? 'bg-emerald-500 border-emerald-500'
                  : 'border-gray-300 dark:border-gray-600'
              }`}
              accessibilityRole="button"
              accessibilityLabel={`Use ${option.label} macro approach`}
              accessibilityState={{ selected }}
            >
              <Text
                className={
                  selected ? 'text-white font-semibold' : 'text-gray-600 dark:text-gray-300'
                }
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {editor.approach === 'bodyweight' ? (
        <View className="mt-4">
          <Text className="text-xs mb-1" style={{ color: mutedColor }}>
            Bodyweight (kg)
          </Text>
          <TextInput
            className="rounded-xl border px-3 py-3"
            style={inputStyle}
            value={editor.bodyWeight}
            onChangeText={editor.setBodyWeight}
            keyboardType="decimal-pad"
            accessibilityLabel="Bodyweight in kilograms"
          />
        </View>
      ) : null}

      <Text className="text-sm font-medium mt-5 mb-2" style={{ color: labelColor }}>
        Macro profile
      </Text>
      <View className="flex-row flex-wrap -m-1" accessibilityLabel="Macro profile picker">
        {MACRO_PROFILE_OPTIONS.map((option) => {
          const selected = editor.profile === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => editor.setProfile(option.value)}
              className={`m-1 rounded-lg border px-3 py-2 ${selected ? 'bg-emerald-500 border-emerald-500' : 'border-gray-300 dark:border-gray-600'}`}
              accessibilityRole="button"
              accessibilityLabel={`Use ${option.label} macro profile`}
              accessibilityState={{ selected }}
            >
              <Text
                className={
                  selected ? 'text-white font-semibold' : 'text-gray-600 dark:text-gray-300'
                }
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {editor.profile !== 'none' ? (
        <>
          <View className="flex-row mt-4">
            {(['protein', 'carbs', 'fat'] as const).map((field, index) => {
              const label = field === 'protein' ? 'Protein' : field === 'carbs' ? 'Carbs' : 'Fat';
              return (
                <View
                  key={field}
                  className={`flex-1 ${index === 0 ? 'mr-1' : index === 1 ? 'mx-1' : 'ml-1'}`}
                >
                  <Text className="text-xs mb-1" style={{ color: mutedColor }}>
                    {editor.approach === 'bodyweight'
                      ? `${label} (${
                          editor.profile === 'keto' && field === 'carbs' ? 'g/day' : 'g/kg'
                        })`
                      : `${label} (g)`}
                  </Text>
                  <TextInput
                    className="rounded-xl border px-3 py-3"
                    style={inputStyle}
                    value={
                      editor.approach === 'bodyweight'
                        ? editor.bodyweightMacros[field]
                        : editor.macros[field]
                    }
                    onChangeText={(value) => editor.setMacro(field, value)}
                    keyboardType="decimal-pad"
                    editable={
                      !(
                        editor.approach === 'bodyweight' &&
                        editor.profile === 'keto' &&
                        field === 'carbs'
                      )
                    }
                    accessibilityLabel={`${label} target input`}
                  />
                </View>
              );
            })}
          </View>
          {editor.percentages ? (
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
              Daily total: {editor.macros.protein || '0'} g protein · {editor.macros.carbs || '0'} g
              carbs · {editor.macros.fat || '0'} g fat
            </Text>
          ) : null}
        </>
      ) : (
        <Text className="text-xs mt-3" style={{ color: mutedColor }}>
          Macro targets are turned off for this calorie target.
        </Text>
      )}
    </View>
  );
}
