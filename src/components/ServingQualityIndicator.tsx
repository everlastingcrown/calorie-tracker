import {
  Alert,
  Platform,
  Text,
  TouchableOpacity,
  View,
  type GestureResponderEvent,
} from 'react-native';

export const SERVING_QUALITY_EXPLANATION =
  'By weight: uses the grams you enter directly. A kitchen scale gives the most precise result.\n\n' +
  'High: uses a reliable serving weight from the food source, such as 1 bar = 45 g.\n\n' +
  'Medium: uses a reasonable source value or food-specific estimate, such as a medium apple = 150 g. Actual portions may vary.\n\n' +
  'Low: uses limited source data or a general default because a specific serving weight is unavailable. Weigh the food when precision matters.';

export function showServingQualityExplanation(): void {
  if (Platform.OS === 'web') {
    window.alert(`Serving quality\n\n${SERVING_QUALITY_EXPLANATION}`);
    return;
  }
  Alert.alert('Serving quality', SERVING_QUALITY_EXPLANATION);
}

function handleHelpPress(event?: GestureResponderEvent): void {
  event?.stopPropagation();
  showServingQualityExplanation();
}

interface ServingQualityIndicatorProps {
  label: string;
  selected?: boolean;
  testID?: string;
}

export function ServingQualityIndicator({
  label,
  selected = false,
  testID,
}: ServingQualityIndicatorProps) {
  const textClass = selected ? 'text-emerald-50' : 'text-gray-400 dark:text-gray-400';

  return (
    <View className="flex-row items-center self-start">
      <Text className={`text-[10px] font-medium ${textClass}`} numberOfLines={1}>
        {label}
      </Text>
      <TouchableOpacity
        onPress={handleHelpPress}
        hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
        className="ml-1"
        accessibilityRole="button"
        accessibilityLabel={`${label} serving quality help`}
        accessibilityHint="Explains by weight and the high, medium, and low serving quality levels"
        testID={testID}
      >
        <Text className={`text-[11px] font-semibold ${textClass}`} accessibilityElementsHidden>
          ⓘ
        </Text>
      </TouchableOpacity>
    </View>
  );
}
