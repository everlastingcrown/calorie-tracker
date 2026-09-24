import { useEffect, useState } from 'react';
import { Animated, Text, View } from 'react-native';

/** Only appears while the Add button is pressed, then fills over the hold threshold. */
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
      className="absolute bottom-2 items-center"
      testID="add-food-hold-indicator"
    >
      <Text className="text-[8px] font-bold tracking-wider text-white">HOLD</Text>
      <View className="mt-0.5 h-0.5 w-7 overflow-hidden rounded-full bg-emerald-700">
        <Animated.View
          className="h-full w-full rounded-full bg-white"
          style={{ transform: [{ scaleX: progress }] }}
        />
      </View>
    </View>
  );
}
