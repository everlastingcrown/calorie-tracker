import { Alert, Platform, Text, TouchableOpacity, type GestureResponderEvent } from 'react-native';
import type { FoodQuality } from '@/types';
import { foodQualityLabel } from '@/utils/foodQuality';

const QUALITY_TEXT_CLASS: Record<FoodQuality, string> = {
  high: 'text-emerald-600 dark:text-emerald-400',
  medium: 'text-amber-600 dark:text-amber-400',
  low: 'text-gray-500 dark:text-gray-400',
};

export const FOOD_QUALITY_EXPLANATION =
  'High: the food data is the most complete and reliable.\n\n' +
  'Medium: some details may be incomplete or estimated.\n\n' +
  'Low: more of the data is limited or estimated; check the label when precision matters.';

export function showFoodQualityExplanation(): void {
  if (Platform.OS === 'web') {
    window.alert(`Food data quality\n\n${FOOD_QUALITY_EXPLANATION}`);
    return;
  }
  Alert.alert('Food data quality', FOOD_QUALITY_EXPLANATION);
}

function handlePress(event?: GestureResponderEvent): void {
  event?.stopPropagation();
  showFoodQualityExplanation();
}

interface FoodQualityIndicatorProps {
  quality: FoodQuality | null | undefined;
  className?: string;
  testID?: string;
}

export function FoodQualityIndicator({
  quality,
  className = '',
  testID = 'food-quality-indicator',
}: FoodQualityIndicatorProps) {
  if (!quality) return null;

  const label = foodQualityLabel(quality);

  return (
    <TouchableOpacity
      onPress={handlePress}
      className={`flex-row items-center self-start rounded px-1.5 py-0.5 ${className}`}
      accessibilityRole="button"
      accessibilityLabel={`${label} food data quality`}
      accessibilityHint="Shows what the food data quality levels mean"
      testID={testID}
    >
      <Text className={`text-[10px] font-medium ${QUALITY_TEXT_CLASS[quality]}`}>{label} · ⓘ</Text>
    </TouchableOpacity>
  );
}
