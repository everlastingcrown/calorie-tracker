import { Pressable, Text, View } from 'react-native';

interface FoodLongPressHintBannerProps {
  visible: boolean;
  onDismiss: () => void;
}

export function FoodLongPressHintBanner({ visible, onDismiss }: FoodLongPressHintBannerProps) {
  if (!visible) return null;

  return (
    <View
      className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-800 dark:bg-emerald-950"
      accessibilityRole="alert"
      testID="food-long-press-hint"
    >
      <Text className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">
        Try pressing and holding a food
      </Text>
      <Text className="mt-1 text-xs text-emerald-800 dark:text-emerald-200">
        Long-press food items to reveal more actions and details.
      </Text>
      <Pressable
        onPress={onDismiss}
        className="mt-2 self-start rounded-lg bg-emerald-600 px-3 py-2 dark:bg-emerald-500"
        accessibilityRole="button"
        accessibilityLabel="Dismiss food long-press tip"
      >
        <Text className="text-xs font-semibold text-white">Got it</Text>
      </Pressable>
    </View>
  );
}
