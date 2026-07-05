import { Linking, Text, TouchableOpacity, View } from 'react-native';
import type { Food } from '@/types';
import { getFoodSourceDetailLabels, getOpenFoodFactsProductUrl } from '@/utils/foodSource';

interface FoodSourceRevealProps {
  food: Food;
  visible: boolean;
}

export function FoodSourceReveal({ food, visible }: FoodSourceRevealProps) {
  if (!visible) return null;

  const openFoodFactsUrl = getOpenFoodFactsProductUrl(food);
  const sourceLabels = getFoodSourceDetailLabels(food);

  return (
    <View className="mt-1">
      <Text className="text-xs text-gray-500 dark:text-gray-400">
        {sourceLabels.length > 1 ? 'Sources' : 'Source'}: {sourceLabels.join(', ')}
      </Text>
      {openFoodFactsUrl ? (
        <TouchableOpacity
          onPress={() => Linking.openURL(openFoodFactsUrl)}
          className="mt-2 self-start"
          accessibilityRole="link"
          accessibilityLabel={`Open ${food.name} on Open Food Facts`}
        >
          <Text className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
            Open in Open Food Facts
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
