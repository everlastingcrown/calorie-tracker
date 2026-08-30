import { useState } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import type { AdjustableMealItem } from '@/adjustableMealItems';
import {
  convertAdjustableMealItemUnit,
  toggleAdjustableMealItemIncluded,
} from '@/adjustableMealItems';
import { availableServingUnitOptions } from '@/foodServing';
import { formatEnergyPer100g } from '@/stores/preferencesStore';
import type { UnitPreference } from '@/stores/preferencesStore';
import { ServingQualityIndicator } from '@/components/ServingQualityIndicator';
import { FoodNameText } from '@/components/FoodNameText';

interface Props<T extends AdjustableMealItem> {
  items: T[];
  onChange: (items: T[]) => void;
  units: UnitPreference;
  quantityLabel: (item: T) => string;
  unitLabelPrefix: string;
  excludedContext: string;
  onQuantityDraftChange?: (index: number, quantityStr: string | null) => void;
}

export function AdjustableMealItemList<T extends AdjustableMealItem>({
  items,
  onChange,
  units,
  quantityLabel,
  unitLabelPrefix,
  excludedContext,
  onQuantityDraftChange,
}: Props<T>) {
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({});
  const itemKey = (item: T, index: number) => `${item.food.id}-${index}`;
  const updateItem = (index: number, update: (item: T) => T) =>
    onChange(items.map((item, itemIndex) => (itemIndex === index ? update(item) : item)));
  const commitQuantityDraft = (item: T, index: number) => {
    const key = itemKey(item, index);
    const quantityStr = quantityDrafts[key];
    if (quantityStr == null) return;
    updateItem(index, (current) => ({ ...current, quantityStr }));
    setQuantityDrafts((drafts) => {
      const nextDrafts = { ...drafts };
      delete nextDrafts[key];
      return nextDrafts;
    });
  };

  return (
    <View>
      {items.map((item, index) => (
        <View
          key={`${item.food.id}-${index}`}
          className={`py-3${item.quantityStr === '0' ? ' opacity-60' : ''}${index > 0 ? ' border-t border-contrast-border dark:border-contrast-border-dark' : ''}`}
        >
          <View className="flex-row items-center">
            <View className="flex-1 mr-3">
              <FoodNameText
                name={item.food.name}
                className="text-gray-900 dark:text-gray-50 font-medium"
              />
              <Text className="text-xs text-content-muted dark:text-content-muted-dark mt-0.5">
                {formatEnergyPer100g(item.food.caloriesPer100g, units)}
              </Text>
            </View>
            <TextInput
              className="bg-gray-100 dark:bg-gray-700 rounded-xl px-3 py-2 text-gray-900 dark:text-gray-50 text-center"
              style={{ width: 72 }}
              value={quantityDrafts[itemKey(item, index)] ?? item.quantityStr}
              onChangeText={(quantityStr) => {
                onQuantityDraftChange?.(index, quantityStr);
                setQuantityDrafts((drafts) => ({
                  ...drafts,
                  [itemKey(item, index)]: quantityStr,
                }));
              }}
              onBlur={() => commitQuantityDraft(item, index)}
              keyboardType="numeric"
              returnKeyType="done"
              accessibilityLabel={quantityLabel(item)}
            />
            <TouchableOpacity
              onPress={() => {
                onQuantityDraftChange?.(index, null);
                updateItem(index, toggleAdjustableMealItemIncluded);
              }}
              className={`ml-2 rounded-xl px-3 py-2 ${item.quantityStr === '0' ? 'bg-emerald-50 dark:bg-emerald-950' : 'bg-red-50 dark:bg-red-950'}`}
              accessibilityRole="button"
              accessibilityLabel={`${item.quantityStr === '0' ? `Include ${item.food.name} in` : `Remove ${item.food.name} from`} ${excludedContext}`}
            >
              <Text
                className={`text-sm font-semibold ${item.quantityStr === '0' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}
              >
                {item.quantityStr === '0' ? 'Include' : 'Remove'}
              </Text>
            </TouchableOpacity>
          </View>
          {item.quantityStr === '0' && (
            <Text className="text-xs text-gray-500 dark:text-content-muted dark:text-content-muted-dark mt-1">
              Not included · 0 servings
            </Text>
          )}
          <View className="flex-row flex-wrap mt-2">
            {availableServingUnitOptions(item.food).map((option, optionIndex) => (
              <TouchableOpacity
                key={option.key}
                onPress={() => {
                  const key = itemKey(item, index);
                  const quantityStr = quantityDrafts[key] ?? item.quantityStr;
                  onQuantityDraftChange?.(index, null);
                  updateItem(index, (current) =>
                    convertAdjustableMealItemUnit({ ...current, quantityStr }, option)
                  );
                  setQuantityDrafts((drafts) => {
                    const nextDrafts = { ...drafts };
                    delete nextDrafts[key];
                    return nextDrafts;
                  });
                }}
                className={`px-3 py-2 rounded-xl mb-2${optionIndex > 0 ? ' ml-2' : ''}${
                  item.servingOptionKey === option.key
                    ? ' bg-action dark:bg-emerald-500'
                    : ' bg-gray-100 dark:bg-gray-700'
                }`}
                accessibilityRole="button"
                accessibilityState={{ selected: item.servingOptionKey === option.key }}
                accessibilityLabel={`${unitLabelPrefix} ${option.label}, ${option.qualityLabel}${
                  item.servingOptionKey === option.key ? ', selected' : ''
                }`}
              >
                <Text
                  className={`text-xs font-semibold${
                    item.servingOptionKey === option.key
                      ? ' text-white'
                      : ' text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {option.label}
                </Text>
                <ServingQualityIndicator
                  label={option.qualityLabel}
                  selected={item.servingOptionKey === option.key}
                />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}
