import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import type { HealthPermissionDisclosureProvider } from '@/services/health/HealthPermissionConsentStore';

export const HEALTH_PERMISSION_DISCLOSURE_TEXT =
  'Calorie Tracker reads Active Calories Burned and Total Calories Burned from Health Connect to import calorie burn into your diary and adjust your remaining calorie target. After you connect, the app automatically checks current-day calories about every ten minutes while the app is active and when it becomes active. Imported entries and source details are stored locally on this device. They leave the device only if you choose a JSON export or enable a backup such as Google Drive.';

export const GARMIN_HEALTH_CONNECT_DISCLOSURE_TEXT =
  'On Android, Garmin calorie data reaches Calorie Tracker through Health Connect. This does not sign you in to Garmin or give Calorie Tracker direct access to your Garmin account.';

interface HealthPermissionDisclosureModalProps {
  isDark: boolean;
  onAccept: () => void;
  onDismiss: () => void;
  provider: HealthPermissionDisclosureProvider | null;
}

export function HealthPermissionDisclosureModal({
  isDark,
  onAccept,
  onDismiss,
  provider,
}: HealthPermissionDisclosureModalProps) {
  const textColor = isDark ? '#f3f4f6' : '#1f2937';
  const secondaryTextColor = isDark ? '#d1d5db' : '#4b5563';
  const backgroundColor = isDark ? '#111827' : '#ffffff';
  const borderColor = isDark ? '#374151' : '#d1d5db';

  return (
    <Modal visible={provider !== null} transparent animationType="fade" onRequestClose={onDismiss}>
      <View className="flex-1 justify-center bg-black/60 px-5">
        <View
          className="rounded-2xl border px-5 py-5"
          style={{ backgroundColor, borderColor }}
          accessibilityLabel="Health data permission disclosure"
          accessibilityViewIsModal
          testID="health-permission-disclosure"
        >
          <Text
            className="text-xl font-bold mb-3"
            style={{ color: textColor }}
            accessibilityRole="header"
          >
            Before Health Connect opens
          </Text>
          <ScrollView style={{ maxHeight: 420 }}>
            <Text className="text-sm leading-5" style={{ color: secondaryTextColor }}>
              {HEALTH_PERMISSION_DISCLOSURE_TEXT}
            </Text>
            {provider === 'garmin' ? (
              <Text className="text-sm leading-5 mt-3" style={{ color: secondaryTextColor }}>
                {GARMIN_HEALTH_CONNECT_DISCLOSURE_TEXT}
              </Text>
            ) : null}
            <Text className="text-sm leading-5 mt-3" style={{ color: secondaryTextColor }}>
              Continue to choose whether to allow these read-only permissions in Health Connect. You
              can deny them there, or cancel now.
            </Text>
          </ScrollView>
          <View className="flex-row gap-3 mt-5">
            <Pressable
              onPress={onDismiss}
              className="flex-1 rounded-xl border py-3 items-center"
              style={{ borderColor }}
              accessibilityRole="button"
              accessibilityLabel="Cancel health data permission"
            >
              <Text className="font-semibold" style={{ color: textColor }}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={onAccept}
              className="flex-1 rounded-xl bg-emerald-600 py-3 items-center"
              accessibilityRole="button"
              accessibilityLabel="Continue to Health Connect"
            >
              <Text className="text-white font-semibold">Continue</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
