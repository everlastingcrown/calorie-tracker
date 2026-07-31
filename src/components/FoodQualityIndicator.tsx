import { Alert, Platform, Text, TouchableOpacity, type GestureResponderEvent } from 'react-native';
import type { FoodQuality } from '@/types';
import { foodQualityLabel } from '@/utils/foodQuality';

const QUALITY_BADGE_CLASS: Record<FoodQuality, string> = {
  high: 'bg-emerald-600 dark:bg-emerald-500',
  medium: 'bg-amber-500 dark:bg-amber-400',
  low: 'bg-gray-500 dark:bg-gray-400',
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
      className={`h-4 w-4 items-center justify-center self-start rounded-full border border-white dark:border-gray-800 ${QUALITY_BADGE_CLASS[quality]} ${className}`}
      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
      accessibilityRole="button"
      accessibilityLabel={`${label} food data quality`}
      accessibilityHint="Shows what the food data quality levels mean"
      testID={testID}
    >
      <Text className="text-[9px] font-bold leading-none text-white">{label.slice(0, 1)}</Text>
    </TouchableOpacity>
  );
}
