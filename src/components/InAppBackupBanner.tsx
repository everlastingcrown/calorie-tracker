import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useInAppNotificationStore } from '@/stores/inAppNotificationStore';
import { usePreferencesStore } from '@/stores/preferencesStore';

export function InAppBackupBanner({ isDark }: { isDark: boolean }) {
  const insets = useSafeAreaInsets();
  const notification = useInAppNotificationStore((state) => state.notifications[0]);
  const dismiss = useInAppNotificationStore((state) => state.dismiss);
  const enabled = usePreferencesStore((state) => state.preferences.inAppNotificationsEnabled);

  useEffect(() => {
    if (!notification || !enabled) return;
    const timer = setTimeout(() => dismiss(notification.id), 6000);
    return () => clearTimeout(timer);
  }, [dismiss, enabled, notification]);

  if (!enabled || !notification) return null;
  return (
    <View
      pointerEvents="box-none"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID="in-app-notification-overlay"
      style={{
        position: 'absolute',
        top: insets.top + 4,
        left: insets.left + 8,
        right: insets.right + 8,
        zIndex: 1000,
        elevation: 20,
      }}
    >
      <Pressable
        onPress={() => dismiss(notification.id)}
        accessibilityRole="button"
        accessibilityLabel={
          notification.kind === 'dataset'
            ? 'Dismiss dataset notification'
            : 'Dismiss backup notification'
        }
        accessibilityHint={[notification.title, notification.message].filter(Boolean).join('. ')}
        testID={notification.kind === 'dataset' ? 'in-app-dataset-banner' : 'in-app-backup-banner'}
        style={{
          minHeight: 48,
          paddingHorizontal: 12,
          paddingVertical: 6,
          justifyContent: 'center',
          borderRadius: 12,
          borderWidth: 1,
          backgroundColor: isDark ? '#451a03' : '#fffbeb',
          borderColor: isDark ? '#92400e' : '#fbbf24',
        }}
      >
        <Text
          numberOfLines={1}
          style={{ fontSize: 14, fontWeight: '600', color: isDark ? '#fef3c7' : '#92400e' }}
        >
          {notification.title}
        </Text>
        {notification.message ? (
          <Text numberOfLines={1} style={{ fontSize: 12, color: isDark ? '#fde68a' : '#78350f' }}>
            {notification.message}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}
