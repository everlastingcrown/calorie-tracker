import { useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import type { FoodDatabaseUpdate } from '@/services/food-database';

interface FoodDatabaseUpdateBannerProps {
  updates: FoodDatabaseUpdate[];
  isDark: boolean;
  onOpen: () => void;
  onRemindLater: () => void;
  onDismiss: () => void;
}

export function FoodDatabaseUpdateBanner({
  updates,
  isDark,
  onOpen,
  onRemindLater,
  onDismiss,
}: FoodDatabaseUpdateBannerProps) {
  const openedUpdates = useRef<FoodDatabaseUpdate[] | null>(null);
  if (updates.length === 0) return null;
  const details = updates
    .map(
      (update) => `${update.countryName}: ${update.installedVersion} → ${update.availableVersion}`
    )
    .join(' · ');
  const textColor = isDark ? '#fef3c7' : '#78350f';

  return (
    <View
      className="border-b px-4 py-3"
      style={{
        backgroundColor: isDark ? '#451a03' : '#fffbeb',
        borderColor: isDark ? '#92400e' : '#fbbf24',
      }}
      accessibilityRole="alert"
      testID="food-database-update-banner"
    >
      <Text className="text-sm font-semibold" style={{ color: textColor }}>
        Food database updates available
      </Text>
      <Text className="mt-1 text-xs" style={{ color: textColor }}>
        {details}
      </Text>
      <View className="mt-2 flex-row flex-wrap gap-2">
        <Pressable
          onPress={() => {
            if (openedUpdates.current === updates) return;
            openedUpdates.current = updates;
            try {
              onOpen();
            } catch (error) {
              openedUpdates.current = null;
              throw error;
            }
          }}
          className="rounded-lg bg-amber-600 px-3 py-2"
          accessibilityRole="button"
          accessibilityLabel="View food database updates"
        >
          <Text className="text-xs font-semibold text-white">View updates</Text>
        </Pressable>
        <Pressable
          onPress={onRemindLater}
          className="rounded-lg border px-3 py-2"
          style={{ borderColor: isDark ? '#d97706' : '#b45309' }}
          accessibilityRole="button"
          accessibilityLabel="Remind me later about food database updates"
        >
          <Text className="text-xs font-semibold" style={{ color: textColor }}>
            Remind me later
          </Text>
        </Pressable>
        <Pressable
          onPress={onDismiss}
          className="rounded-lg px-3 py-2"
          accessibilityRole="button"
          accessibilityLabel="Don't ask again for these food database updates"
        >
          <Text className="text-xs font-semibold" style={{ color: textColor }}>
            Don&apos;t ask again
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
