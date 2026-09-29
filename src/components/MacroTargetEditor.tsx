import { useState } from 'react';
import type { ReactNode } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import type { MacroTargetEditorState } from '@/hooks/useMacroTargetEditor';
import { MACRO_PROFILE_OPTIONS } from '@/utils/macroProfiles';
import { formatEnergy, usePreferencesStore } from '@/stores/preferencesStore';

interface Props {
  children?: ReactNode;
  editor: MacroTargetEditorState;
  energyUnit: string;
  calorieAccessibilityLabel: string;
  inputStyle: { backgroundColor: string; color: string; borderColor?: string };
  labelColor: string;
  mutedColor?: string;
  calorieValidationMessage?: string | null;
  macroValidationMessage?: string | null;
  macroWarningMessage?: string | null;
  finalCalories?: string | null;
  finalMacros?: { protein: number | null; carbs: number | null; fat: number | null } | null;
  onOpenCalculator?: () => void;
  calculatorDisabled?: boolean;
  onApplyBmr?: () => void;
  bmrCalories?: number | null;
  onApplyMacros?: () => void;
  macroCalories?: number | null;
  macroApplyDisabled?: boolean;
  currentCalories?: number;
}

const APPROACH_OPTIONS = [
  { value: 'grams', label: 'Grams' },
  { value: 'percentage', label: 'Percentage' },
  { value: 'bodyweight', label: 'Bodyweight' },
  { value: 'none', label: 'None' },
] as const;

export function MacroTargetEditor({
  children,
  editor,
  energyUnit,
  calorieAccessibilityLabel,
  inputStyle,
  labelColor,
  mutedColor = '#9ca3af',
  calorieValidationMessage,
  macroValidationMessage,
  macroWarningMessage,
  finalCalories,
  finalMacros,
  onOpenCalculator,
  calculatorDisabled = false,
  onApplyBmr,
  bmrCalories,
  onApplyMacros,
  macroCalories,
  macroApplyDisabled,
  currentCalories,
}: Props) {
  const units = usePreferencesStore((state) => state.preferences.units);
  const [openDropdown, setOpenDropdown] = useState<'approach' | 'profile' | null>(null);
  const [showBodyweightInfo, setShowBodyweightInfo] = useState(false);
  const macros =
    editor.approach === 'percentage'
      ? editor.percentageMacros
      : editor.approach === 'bodyweight'
        ? editor.bodyweightMacros
        : editor.macros;
  const isCalculatorDisabled = calculatorDisabled;

  return (
    <View>
      <Text className="text-sm font-medium" style={{ color: labelColor }}>
        Daily target ({energyUnit})
      </Text>
      <View className="mt-2 flex-row items-center gap-2">
        <TextInput
          value={editor.calories}
          onChangeText={editor.setManualCalories}
          onBlur={editor.commitManualCalories}
          onEndEditing={editor.commitManualCalories}
          keyboardType="numeric"
          className="flex-1 rounded-xl border px-4 py-3 text-lg"
          style={inputStyle}
          accessibilityLabel={calorieAccessibilityLabel}
        />
        {finalCalories ? (
          <View className="flex-1 min-w-0 pl-2" testID="adjusted-calorie-target">
            <Text className="text-xs text-gray-500 dark:text-gray-400">Adjusted</Text>
            <Text className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
              {finalCalories}/day
            </Text>
          </View>
        ) : null}
      </View>
      {onApplyMacros && macroCalories != null ? (
        <Pressable
          onPress={onApplyMacros}
          disabled={macroApplyDisabled || macroCalories === currentCalories}
          className="mt-2 self-start rounded-xl border px-3 py-2"
          style={{
            borderColor: inputStyle.borderColor,
            opacity: macroApplyDisabled || macroCalories === currentCalories ? 0.5 : 1,
          }}
          accessibilityRole="button"
          accessibilityLabel={`Apply macros: ${formatEnergy(macroCalories, units)}`}
          accessibilityState={{ disabled: macroApplyDisabled || macroCalories === currentCalories }}
        >
          <Text className="font-semibold" style={{ color: inputStyle.color }}>
            Apply macros: {formatEnergy(macroCalories, units)}
          </Text>
        </Pressable>
      ) : null}
      {onOpenCalculator ? (
        <View className="mt-2 flex-row flex-wrap items-center gap-2">
          {onApplyBmr ? (
            <Pressable
              onPress={onApplyBmr}
              disabled={isCalculatorDisabled}
              className="rounded-xl border px-3 py-2"
              style={{
                borderColor: inputStyle.borderColor,
                opacity: isCalculatorDisabled ? 0.5 : 1,
              }}
              accessibilityRole="button"
              accessibilityLabel={
                bmrCalories == null
                  ? 'Apply BMR: configure body measurements'
                  : `Apply BMR: ${formatEnergy(bmrCalories, units)}`
              }
              accessibilityState={{ disabled: isCalculatorDisabled }}
            >
              <Text className="font-semibold" style={{ color: inputStyle.color }}>
                {bmrCalories == null
                  ? 'Apply BMR'
                  : `Apply BMR: ${formatEnergy(bmrCalories, units)}`}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={onOpenCalculator}
            className="rounded-xl border px-3 py-2"
            style={{ borderColor: inputStyle.borderColor }}
            accessibilityRole="button"
            accessibilityLabel="Open target calorie calculator"
          >
            <Text className="font-semibold" style={{ color: inputStyle.color }}>
              ⚙
            </Text>
          </Pressable>
        </View>
      ) : null}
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
        <Pressable
          onPress={() => setOpenDropdown(openDropdown === 'approach' ? null : 'approach')}
          className="rounded-xl border border-gray-300 dark:border-gray-600 px-3 py-3"
          accessibilityRole="button"
          accessibilityLabel="Macro approach dropdown"
          accessibilityState={{ expanded: openDropdown === 'approach' }}
        >
          <Text style={{ color: inputStyle.color }}>
            {APPROACH_OPTIONS.find((option) => option.value === editor.approach)?.label} ▾
          </Text>
        </Pressable>
        {openDropdown === 'approach' ? (
          <View accessibilityLabel="Macro approach picker">
            {APPROACH_OPTIONS.map((option) => {
              const selected = editor.approach === option.value;
              return (
                <View key={option.value} className="flex-row items-center">
                  <Pressable
                    onPress={() => {
                      editor.setApproach(option.value);
                      setOpenDropdown(null);
                      setShowBodyweightInfo(false);
                    }}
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
                  {option.value === 'bodyweight' ? (
                    <Pressable
                      onPress={() => setShowBodyweightInfo((shown) => !shown)}
                      accessibilityRole="button"
                      accessibilityLabel="About bodyweight macro approach"
                      className="px-3 py-2"
                    >
                      <Text className="text-emerald-700 dark:text-emerald-300">ⓘ</Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}
        {showBodyweightInfo ? (
          <Text
            className="mt-2 text-xs text-gray-600 dark:text-gray-300"
            testID="bodyweight-macro-info"
          >
            Macros start from your bodyweight and selected profile. Activity level and weight gain
            or loss change adjusted calories. Locked macros stay fixed; unlocked macros share the
            calorie change proportionally. Macros converted to kcal are the source of truth for the
            plan. If all macros are locked, target calories may differ from macro calories.
          </Text>
        ) : null}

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
            <Pressable
              onPress={() => setOpenDropdown(openDropdown === 'profile' ? null : 'profile')}
              className="rounded-xl border border-gray-300 dark:border-gray-600 px-3 py-3"
              accessibilityRole="button"
              accessibilityLabel="Macro profile dropdown"
              accessibilityState={{ expanded: openDropdown === 'profile' }}
            >
              <Text style={{ color: inputStyle.color }}>
                {MACRO_PROFILE_OPTIONS.find((option) => option.value === editor.profile)?.label} ▾
              </Text>
            </Pressable>
            {openDropdown === 'profile' ? (
              <View accessibilityLabel="Macro profile picker">
                {MACRO_PROFILE_OPTIONS.map((option) => {
                  const selected = editor.profile === option.value;
                  return (
                    <Pressable
                      key={option.value}
                      onPress={() => {
                        editor.setProfile(option.value);
                        setOpenDropdown(null);
                      }}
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
            ) : null}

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
                    {editor.approach === 'bodyweight' ? (
                      <Pressable
                        onPress={() => editor.toggleMacroLock(field)}
                        accessibilityRole="button"
                        accessibilityLabel={`${editor.macroLocks[field] ? 'Unlock' : 'Lock'} ${label.toLowerCase()}`}
                        accessibilityState={{ selected: editor.macroLocks[field] }}
                        className="mb-1 self-start"
                      >
                        <Text className="text-xs text-emerald-700 dark:text-emerald-300">
                          {editor.macroLocks[field] ? '🔒 Locked' : '🔓 Unlocked'}
                        </Text>
                      </Pressable>
                    ) : null}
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
                    {finalMacros ? (
                      <View className="mt-1" testID={`adjusted-${field}-target`}>
                        <Text className="text-xs text-gray-500 dark:text-gray-400">Adjusted</Text>
                        <Text className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                          {finalMacros[field] ?? '—'}g
                        </Text>
                      </View>
                    ) : null}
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
                Daily total: {finalMacros?.protein ?? editor.macros.protein ?? '0'} g protein ·{' '}
                {finalMacros?.carbs ?? editor.macros.carbs ?? '0'} g carbs ·{' '}
                {finalMacros?.fat ?? editor.macros.fat ?? '0'} g fat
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
            {macroWarningMessage ? (
              <Text
                className="mt-2 text-sm text-amber-700 dark:text-amber-300"
                accessibilityLiveRegion="polite"
                testID="macro-target-warning"
              >
                {macroWarningMessage}
              </Text>
            ) : null}
          </>
        )}
        {children}
      </View>
    </View>
  );
}
