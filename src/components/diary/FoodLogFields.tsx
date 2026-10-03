import { useRef } from 'react';
import { Text, TextInput, TouchableOpacity, View, ScrollView } from 'react-native';
import { ServingQualityIndicator } from '@/components/ServingQualityIndicator';
import {
  availableServingUnitOptions,
  convertServingQuantityInputForUnit,
  servingQuantityFromGrams,
  formatServingQuantity,
  servingUnitDisplayLabel,
  type ServingUnitOption,
} from '@/foodServing';
import { formatEnergy, type UnitPreference } from '@/stores/preferencesStore';
import { formatFoodMacrosForGrams } from './diaryScreenHelpers';
import { FoodLogMealFields } from './FoodLogMealFields';
import { resolveFoodLogServing } from '@/utils/foodLogServing';
import type { Food, DiaryEntry, ServingUnit } from '@/types';

type Props = {
  food: Food;
  quantity: string;
  unit: ServingUnit;
  optionKey: string;
  gramsPerUnit: number | null;
  mealType: DiaryEntry['mealType'];
  units: UnitPreference;
  onQuantityChange: (quantity: string) => void;
  onOptionChange: (
    option: Pick<ServingUnitOption, 'key' | 'unit' | 'gramsPerUnit'>,
    quantity: string
  ) => void;
  onMealTypeChange: (mealType: DiaryEntry['mealType']) => void;
  onSubmit: () => void;
  autoFocus?: boolean;
  quantityLabel: string;
  unitLabel: string;
  mealLabelPrefix?: string;
  nutritionTestID?: string;
};

// Mount with a food/session key so remembered quantities belong to one editing session.
export function FoodLogFields({
  food,
  quantity,
  unit,
  optionKey,
  gramsPerUnit,
  mealType,
  units,
  onQuantityChange,
  onOptionChange,
  onMealTypeChange,
  onSubmit,
  quantityLabel,
  unitLabel,
  autoFocus = false,
  mealLabelPrefix = '',
  nutritionTestID,
}: Props) {
  const quantities = useRef<Record<string, string>>({});
  function changeOption(option: Pick<ServingUnitOption, 'key' | 'unit' | 'gramsPerUnit'>) {
    if (option.key === optionKey) return;
    const currentServing = resolveFoodLogServing(food, quantity, unit, gramsPerUnit);
    const nextQuantity =
      quantities.current[option.key] ??
      (option.gramsPerUnit != null
        ? '1'
        : currentServing
          ? formatServingQuantity(
              servingQuantityFromGrams({
                foodName: food.name,
                quantityG: currentServing.quantityG,
                unit: option.unit,
                servingSizeG: food.servingSizeG,
                servingUnit: food.servingUnit,
                servingWeightsG: food.servingWeightsG,
              })
            )
          : convertServingQuantityInputForUnit({ food, quantity, unit, nextUnit: option.unit }));
    quantities.current[optionKey] = quantity;
    quantities.current[option.key] = nextQuantity;
    onOptionChange(option, nextQuantity);
  }
  const serving = resolveFoodLogServing(food, quantity, unit, gramsPerUnit);
  const previewCalories = serving
    ? Math.round((food.caloriesPer100g * serving.quantityG) / 100)
    : null;
  const previewMacroLine = serving ? formatFoodMacrosForGrams(food, serving.quantityG) : null;
  return (
    <>
      <Text className="text-xs font-semibold text-gray-400 uppercase tracking-widest mb-2">
        Serving
      </Text>
      <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
        Quantity ({servingUnitDisplayLabel(food, unit)})
      </Text>
      <TextInput
        className="bg-gray-100 dark:bg-gray-700 rounded-xl px-4 py-3 text-gray-900 dark:text-gray-50 mb-3"
        autoFocus={autoFocus}
        value={quantity}
        onChangeText={onQuantityChange}
        keyboardType="numeric"
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        accessibilityLabel={quantityLabel}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-3">
        {availableServingUnitOptions(food).map(
          ({ key, unit, label, qualityLabel, gramsPerUnit }, idx) => (
            <TouchableOpacity
              key={key}
              onPress={() => changeOption({ key, unit, gramsPerUnit })}
              className={`rounded-xl px-3 py-2 border${idx > 0 ? ' ml-2' : ''}${
                optionKey === key
                  ? ' bg-emerald-500 border-emerald-500'
                  : ' bg-gray-100 dark:bg-gray-700 border-gray-100 dark:border-gray-700'
              }`}
              accessibilityRole="button"
              accessibilityState={{ selected: optionKey === key }}
              accessibilityLabel={`${unitLabel} ${label}, ${qualityLabel}${
                optionKey === key ? ', selected' : ''
              }`}
            >
              <Text
                className={`text-sm font-semibold${
                  optionKey === key ? ' text-white' : ' text-gray-700 dark:text-gray-200'
                }`}
                numberOfLines={1}
              >
                {label}
              </Text>
              <ServingQualityIndicator label={qualityLabel} selected={optionKey === key} />
            </TouchableOpacity>
          )
        )}
      </ScrollView>

      {previewCalories !== null && (
        <View
          className="rounded-xl bg-emerald-50 dark:bg-emerald-950 px-4 py-3 mb-5"
          accessibilityLabel={`Serving nutrition, ${formatEnergy(previewCalories, units)}, ${previewMacroLine}`}
          testID={nutritionTestID}
        >
          <Text className="text-emerald-700 dark:text-emerald-300 text-xs font-semibold uppercase tracking-widest text-center mb-1">
            Your entry
          </Text>
          <Text className="text-emerald-700 dark:text-emerald-300 text-base font-bold text-center">
            {formatEnergy(previewCalories, units)}
          </Text>
          <Text className="text-emerald-700 dark:text-emerald-300 text-sm text-center mt-1">
            {previewMacroLine}
          </Text>
          <Text className="text-gray-500 dark:text-gray-400 text-xs text-center mt-1">
            Protein · Carbs · Fat
          </Text>
        </View>
      )}

      <FoodLogMealFields
        mealType={mealType}
        onMealTypeChange={onMealTypeChange}
        mealLabelPrefix={mealLabelPrefix}
      />
    </>
  );
}
