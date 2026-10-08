import { useState } from 'react';
import type { ReactNode } from 'react';
import { Image, Modal, Pressable, Text, TextInput, View } from 'react-native';
import type { MacroTargetEditorState } from '@/hooks/useMacroTargetEditor';
import { MACRO_PROFILE_OPTIONS } from '@/utils/macroProfiles';
import { macroAdjustmentSteps } from '@/utils/macroAdjustmentSteps';
import { canApplyCalculatedCalories, type TargetCalculatorActivity } from '@/utils/calorieTargets';
import {
  formatEnergy,
  formatEnergyInputValue,
  usePreferencesStore,
} from '@/stores/preferencesStore';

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
  adjustment?: { baseCalories: number; finalCalories: number; activity: TargetCalculatorActivity };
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
  adjustment,
}: Props) {
  const units = usePreferencesStore((state) => state.preferences.units);
  const [openDropdown, setOpenDropdown] = useState<'approach' | 'profile' | null>(null);
  const [showBodyweightInfo, setShowBodyweightInfo] = useState(false);
  const [showMacroCaloriesInfo, setShowMacroCaloriesInfo] = useState(false);
  const [openMacro, setOpenMacro] = useState<'protein' | 'carbs' | 'fat' | null>(null);
  const macros =
    editor.approach === 'percentage'
      ? editor.percentageMacros
      : editor.approach === 'bodyweight'
        ? editor.bodyweightMacros
        : editor.macros;
  const bmrMatchesTarget =
    bmrCalories != null &&
    !canApplyCalculatedCalories(editor.calories, formatEnergyInputValue(bmrCalories, units));
  const isCalculatorDisabled = calculatorDisabled || bmrCalories == null || bmrMatchesTarget;

  return (
    <View>
      <View className="flex-row items-center justify-between">
        <Text className="text-sm font-medium" style={{ color: labelColor }}>
          Daily target ({energyUnit})
        </Text>
        <Pressable
          onPress={() => setShowMacroCaloriesInfo((shown) => !shown)}
          accessibilityRole="button"
          accessibilityLabel="How calories are derived from macros"
          accessibilityState={{ expanded: showMacroCaloriesInfo }}
          aria-expanded={showMacroCaloriesInfo}
          className="items-center justify-center"
          style={{ minWidth: 44, minHeight: 44 }}
        >
          <Text className="text-lg text-gray-600 dark:text-gray-300">ⓘ</Text>
        </Pressable>
      </View>
      {showMacroCaloriesInfo ? (
        <Text
          className="mt-2 text-sm text-gray-600 dark:text-gray-300"
          accessibilityLiveRegion="polite"
          testID="macro-calories-info"
        >
          Protein and carbs each provide 4 kcal per gram; fat provides 9 kcal per gram. Multiply
          each daily target in grams by its rate, then add them: daily macro calories = protein × 4
          + carbs × 4 + fat × 9. For example, 100g protein + 200g carbs + 60g fat = 1740 kcal/day. A
          separately set calorie target can differ from this macro total.
        </Text>
      ) : null}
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
              accessibilityHint={bmrMatchesTarget ? 'Target calories already match BMR' : undefined}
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
            <Image
              source={require('@/assets/calculator/cog.png')}
              style={{ width: 16, height: 20, tintColor: inputStyle.color }}
              resizeMode="contain"
              accessible={false}
              testID="target-calculator-cog-icon"
            />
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
                      accessibilityState={{ expanded: showBodyweightInfo }}
                      aria-expanded={showBodyweightInfo}
                      className="items-center justify-center px-3 py-2"
                      style={{ minWidth: 44, minHeight: 44 }}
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
            accessibilityLiveRegion="polite"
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
                        className="mb-1 self-start flex-row items-center gap-1"
                      >
                        <Image
                          source={
                            editor.macroLocks[field]
                              ? require('@/assets/calculator/locked.png')
                              : require('@/assets/calculator/unlocked.png')
                          }
                          style={{ width: 12, height: 16 }}
                          resizeMode="contain"
                          accessible={false}
                          testID={`macro-${field}-lock-icon`}
                        />
                        <Text className="text-xs text-emerald-700 dark:text-emerald-300">
                          {editor.macroLocks[field] ? 'Locked' : 'Unlocked'}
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
                      <Pressable
                        onPress={() => setOpenMacro(field)}
                        className="mt-2 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-2 dark:border-emerald-700 dark:bg-emerald-950"
                        testID={`adjusted-${field}-target`}
                        accessibilityRole="button"
                        accessibilityLabel={`Explain adjusted ${label.toLowerCase()} target`}
                      >
                        <Text className="text-xs text-emerald-800 dark:text-emerald-200">
                          Final ↗
                        </Text>
                        <Text className="text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                          {finalMacros[field] ?? '—'}g
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>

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
      <Modal
        visible={openMacro !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setOpenMacro(null)}
      >
        <Pressable
          className="flex-1 justify-center bg-black/50 px-5"
          onPress={() => setOpenMacro(null)}
          accessibilityLabel="Close macro explanation"
        >
          <Pressable
            onPress={(event) => event.stopPropagation()}
            className="rounded-2xl bg-white p-5 dark:bg-gray-900"
            testID="macro-adjustment-explanation"
          >
            <Text className="mb-3 text-lg font-semibold text-gray-900 dark:text-white">
              {openMacro === 'protein' ? 'Protein' : openMacro === 'carbs' ? 'Carbs' : 'Fat'} daily
              grams
            </Text>
            {openMacro && finalMacros?.[openMacro] != null && adjustment?.baseCalories ? (
              macroAdjustmentSteps({
                field: openMacro,
                approach: editor.approach,
                baseMacros: editor.macros,
                finalGrams: finalMacros[openMacro],
                locks: editor.macroLocks,
                ...adjustment,
              }).map((step, index) => (
                <View key={step.label} className="mb-2 flex-row justify-between gap-2">
                  <Text className="flex-1 text-sm text-gray-700 dark:text-gray-200">
                    {step.label}
                    {index && editor.approach === 'bodyweight' && editor.macroLocks[openMacro]
                      ? ' · locked'
                      : ''}
                  </Text>
                  <Text className="text-sm font-medium text-gray-900 dark:text-white">
                    {index
                      ? `${step.change >= 0 ? '+' : ''}${Number(step.change.toFixed(3))}g → `
                      : ''}
                    {step.grams}g
                  </Text>
                </View>
              ))
            ) : (
              <Text className="text-sm text-gray-700 dark:text-gray-200">
                Enter a valid calorie target and macro inputs to see the calculation.
              </Text>
            )}
            <Text className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              Activity changes calories first; the weekly goal changes them next. Unlocked
              bodyweight macros share those changes. Final grams can include decimals from calorie
              conversion.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
