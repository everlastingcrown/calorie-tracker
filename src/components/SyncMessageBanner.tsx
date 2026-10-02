import { Pressable, Text, View } from 'react-native';

interface SyncMessageBannerProps {
  title: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  isDark: boolean;
  testID?: string;
}

export function SyncMessageBanner({
  title,
  message,
  actionLabel,
  onAction,
  isDark,
  testID,
}: SyncMessageBannerProps) {
  return (
    <View
      className="rounded-xl border px-3 py-3 mb-3"
      style={{
        backgroundColor: isDark ? '#451a03' : '#fffbeb',
        borderColor: isDark ? '#92400e' : '#fbbf24',
      }}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <Text
        className="text-sm font-semibold mb-1"
        style={{ color: isDark ? '#fef3c7' : '#92400e' }}
      >
        {title}
      </Text>
      <Text className="text-xs" style={{ color: isDark ? '#fde68a' : '#78350f' }}>
        {message}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          className="self-start rounded-lg px-3 py-2 mt-2"
          style={{ backgroundColor: isDark ? '#f59e0b' : '#d97706' }}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text className="text-white text-xs font-semibold">{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
