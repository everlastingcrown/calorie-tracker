import { Pressable, Text, View } from 'react-native';
import { CalorieTargetCalculator } from '@/components/CalorieTargetCalculator';
import { MacroTargetEditor } from '@/components/MacroTargetEditor';
import { TargetAdjustments } from '@/components/TargetAdjustments';
import type { MacroTargetEditorState } from '@/hooks/useMacroTargetEditor';
import type { CalorieTargetCalculatorDraft } from '@/utils/calorieTargetCalculatorDraft';
import type { TargetCalculatorResult } from '@/utils/calorieTargets';
import type { TargetCalculatorActivity } from '@/utils/calorieTargets';

interface Props {
  editor: MacroTargetEditorState;
  draft: CalorieTargetCalculatorDraft;
  onDraftChange: (draft: CalorieTargetCalculatorDraft) => void;
  onResultChange?: (result: TargetCalculatorResult | null) => void;
  onSave: () => void;
  onReset: () => void;
  saveDisabled?: boolean;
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

export function UnifiedTargetCalculator({
  editor,
  draft,
  onDraftChange,
  onResultChange,
  onSave,
  onReset,
  saveDisabled,
  energyUnit,
  calorieAccessibilityLabel,
  inputStyle,
  labelColor,
  mutedColor,
  calorieValidationMessage,
  macroValidationMessage,
  macroWarningMessage,
  finalCalories,
  finalMacros,
  onOpenCalculator,
  calculatorDisabled,
  onApplyBmr,
  bmrCalories,
  onApplyMacros,
  macroCalories,
  macroApplyDisabled,
  currentCalories,
  adjustment,
}: Props) {
  return (
    <View testID="unified-target-calculator">
      <MacroTargetEditor
        editor={editor}
        energyUnit={energyUnit}
        calorieAccessibilityLabel={calorieAccessibilityLabel}
        inputStyle={inputStyle}
        labelColor={labelColor}
        mutedColor={mutedColor}
        calorieValidationMessage={calorieValidationMessage}
        macroValidationMessage={macroValidationMessage}
        macroWarningMessage={macroWarningMessage}
        finalCalories={finalCalories}
        finalMacros={finalMacros}
        onOpenCalculator={onOpenCalculator}
        calculatorDisabled={calculatorDisabled}
        onApplyBmr={onApplyBmr}
        bmrCalories={bmrCalories}
        onApplyMacros={onApplyMacros}
        macroCalories={macroCalories}
        macroApplyDisabled={macroApplyDisabled}
        currentCalories={currentCalories}
        adjustment={adjustment}
      >
        <TargetAdjustments
          draft={draft}
          onChange={onDraftChange}
          inputStyle={inputStyle}
          labelColor={labelColor}
        />
      </MacroTargetEditor>
      {!onOpenCalculator && editor.approach !== 'bodyweight' ? (
        <View className="mt-5 border-t pt-4" style={{ borderColor: inputStyle.borderColor }}>
          <CalorieTargetCalculator
            embedded
            draft={draft}
            onDraftChange={onDraftChange}
            onResultChange={onResultChange}
          />
        </View>
      ) : null}
      <View className="mt-4 flex-row gap-3">
        <Pressable
          onPress={onReset}
          className="flex-1 rounded-xl border border-gray-400 dark:border-gray-500 px-5 py-3"
          accessibilityRole="button"
          accessibilityLabel="Reset all target changes"
        >
          <Text className="text-center font-semibold text-gray-700 dark:text-gray-200">Reset</Text>
        </Pressable>
        <Pressable
          onPress={onSave}
          disabled={saveDisabled}
          className="flex-1 rounded-xl bg-emerald-500 px-5 py-3 disabled:cursor-not-allowed"
          style={{ opacity: saveDisabled ? 0.5 : 1 }}
          accessibilityRole="button"
          accessibilityLabel="Save"
          accessibilityState={{ disabled: saveDisabled }}
        >
          <Text className="text-center font-semibold text-white">Save</Text>
        </Pressable>
      </View>
    </View>
  );
}
