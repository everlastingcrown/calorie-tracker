import { useEffect } from 'react';
import { useInAppNotificationStore } from '@/stores/inAppNotificationStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { SyncMessageBanner } from './SyncMessageBanner';

export function InAppBackupBanner({ isDark }: { isDark: boolean }) {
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
    <SyncMessageBanner
      title={notification.title}
      message={notification.message}
      isDark={isDark}
      actionLabel={
        notification.kind === 'dataset'
          ? 'Dismiss dataset notification'
          : 'Dismiss backup notification'
      }
      onAction={() => dismiss(notification.id)}
      testID={notification.kind === 'dataset' ? 'in-app-dataset-banner' : 'in-app-backup-banner'}
    />
  );
}
