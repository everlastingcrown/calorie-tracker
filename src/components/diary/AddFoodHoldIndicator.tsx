import { useEffect, useState } from 'react';
import { Animated, Text, View } from 'react-native';

/** Shows hold progress above the Add button, clear of either pressing thumb. */
export function AddFoodHoldIndicator({ pressed }: { pressed: boolean }) {
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    progress.stopAnimation();
    if (pressed) {
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: 350,
        useNativeDriver: true,
      }).start();
    } else {
      progress.setValue(0);
    }
  }, [pressed, progress]);

  if (!pressed) return null;

  return (
    <View
      pointerEvents="none"
      className="absolute bottom-28 right-6 w-32 rounded-xl bg-gray-900 px-3 py-2 dark:bg-gray-100"
      testID="add-food-hold-indicator"
    >
      <Text className="text-center text-[10px] font-bold tracking-wide text-white dark:text-gray-900">
        HOLD FOR MORE
      </Text>
      <View className="mt-1 h-1 overflow-hidden rounded-full bg-gray-600 dark:bg-gray-300">
        <Animated.View
          className="h-full w-full rounded-full bg-emerald-400 dark:bg-emerald-600"
          testID="add-food-hold-progress"
          style={{ transform: [{ scaleX: progress }] }}
        />
      </View>
    </View>
  );
}
