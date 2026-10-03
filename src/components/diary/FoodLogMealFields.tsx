import { Text, TouchableOpacity, View } from 'react-native';
import { MEAL_TYPES } from '@/eatAgain';
import { MEAL_LABELS } from './diaryScreenConstants';
import type { DiaryEntry } from '@/types';

export function FoodLogMealFields({
  mealType,
  onMealTypeChange,
  mealLabelPrefix = '',
}: {
  mealType: DiaryEntry['mealType'];
  onMealTypeChange: (mealType: DiaryEntry['mealType']) => void;
  mealLabelPrefix?: string;
}) {
  return (
    <>
      <Text className="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">Meal type</Text>
      <View className="flex-row mb-6">
        {MEAL_TYPES.map((mt, idx) => (
          <TouchableOpacity
            key={mt}
            onPress={() => onMealTypeChange(mt)}
            accessibilityRole="button"
            accessibilityLabel={`${mealLabelPrefix}${MEAL_LABELS[mt]}`}
            accessibilityState={{ checked: mealType === mt }}
            className={`flex-1 py-2.5 rounded-xl items-center${idx > 0 ? ' ml-2' : ''}${mealType === mt ? ' bg-emerald-500' : ' bg-gray-100 dark:bg-gray-700'}`}
          >
            <Text
              className={`text-xs font-semibold${mealType === mt ? ' text-white' : ' text-gray-600 dark:text-gray-300'}`}
              numberOfLines={1}
            >
              {MEAL_LABELS[mt]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </>
  );
}
