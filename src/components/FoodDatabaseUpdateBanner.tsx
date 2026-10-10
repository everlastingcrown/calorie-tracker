import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
  const insets = useSafeAreaInsets();
  const [expanded, setExpanded] = useState(false);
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
      pointerEvents="box-none"
      testID="food-database-update-overlay"
      style={{
        position: 'absolute',
        top: insets.top + 4,
        left: insets.left + 8,
        right: insets.right + 8,
        zIndex: 1000,
        elevation: 20,
      }}
    >
      <View
        testID="food-database-update-banner"
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        style={{
          paddingHorizontal: 12,
          paddingVertical: 6,
          borderRadius: 12,
          borderWidth: 1,
          backgroundColor: isDark ? '#451a03' : '#fffbeb',
          borderColor: isDark ? '#92400e' : '#fbbf24',
        }}
      >
        <View className="flex-row items-center gap-2">
          <Pressable
            onPress={() => setExpanded(!expanded)}
            accessibilityRole="button"
            accessibilityLabel={`${expanded ? 'Hide' : 'Show'} food database update options`}
            accessibilityState={{ expanded }}
            style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}
          >
            <Text numberOfLines={1} className="text-sm font-semibold" style={{ color: textColor }}>
              Food database updates available
            </Text>
            <Text className="text-xs" style={{ color: textColor }}>
              {expanded ? 'Hide options' : 'Options'}
            </Text>
          </Pressable>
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
            style={{ minHeight: 48, justifyContent: 'center' }}
            accessibilityRole="button"
            accessibilityLabel="View food database updates"
          >
            <Text className="text-xs font-semibold text-white">View updates</Text>
          </Pressable>
        </View>
        {expanded ? (
          <View>
            <Text numberOfLines={2} className="mt-1 text-xs" style={{ color: textColor }}>
              {details}
            </Text>
            <View className="mt-2 flex-row flex-wrap gap-2">
              <Pressable
                onPress={onRemindLater}
                className="rounded-lg border px-3 py-2"
                style={{
                  minHeight: 48,
                  justifyContent: 'center',
                  borderColor: isDark ? '#d97706' : '#b45309',
                }}
                accessibilityRole="button"
                accessibilityLabel="Remind me later about food database updates"
              >
                <Text className="text-xs font-semibold" style={{ color: textColor }}>
                  Remind me later
                </Text>
              </Pressable>
              <Pressable
                style={{ minHeight: 48, justifyContent: 'center' }}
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
        ) : null}
      </View>
    </View>
  );
}
