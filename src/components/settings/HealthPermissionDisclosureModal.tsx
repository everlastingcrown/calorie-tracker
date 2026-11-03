import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { getHealthConnectDisclosureStrings } from '@/i18n/healthConnectDisclosure';
import type { HealthPermissionDisclosureProvider } from '@/services/health/HealthPermissionConsentStore';

const HEALTH_PERMISSION_DATA_FLOW_TEXT =
  'After you connect, the app automatically checks current-day calories about every ten minutes while the app is active and when it becomes active. Imported entries and source details are stored locally on this device. They leave the device only if you choose a JSON export or use an optional backup provider shown in Settings. The iOS app does not store this health information in iCloud.';

export function healthPermissionDisclosureText(
  provider: HealthPermissionDisclosureProvider | null
): string {
  if (provider === 'apple_health') {
    return `Calorie Tracker reads Active Energy Burned and Basal Energy Burned from Apple Health to calculate and import active or total calorie burn into your diary and adjust your remaining calorie target. ${HEALTH_PERMISSION_DATA_FLOW_TEXT}`;
  }
  const strings = getHealthConnectDisclosureStrings();
  return [
    strings.introduction,
    strings.activeCalories,
    strings.totalCalories,
    strings.calculation,
    strings.sync,
    strings.storage,
  ].join('\n\n');
}

interface HealthPermissionDisclosureModalProps {
  isDark: boolean;
  onAccept: () => void;
  onDismiss: () => void;
  onModalDismiss?: () => void;
  provider: HealthPermissionDisclosureProvider | null;
}

export function HealthPermissionDisclosureModal({
  isDark,
  onAccept,
  onDismiss,
  onModalDismiss,
  provider,
}: HealthPermissionDisclosureModalProps) {
  const textColor = isDark ? '#f3f4f6' : '#1f2937';
  const secondaryTextColor = isDark ? '#d1d5db' : '#4b5563';
  const backgroundColor = isDark ? '#111827' : '#ffffff';
  const borderColor = isDark ? '#374151' : '#d1d5db';
  const providerLabel = provider === 'apple_health' ? 'Apple Health' : 'Health Connect';

  return (
    <Modal
      visible={provider !== null}
      transparent
      animationType="fade"
      onRequestClose={onDismiss}
      onDismiss={onModalDismiss}
    >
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
            {`Before ${providerLabel} opens`}
          </Text>
          <ScrollView style={{ maxHeight: 420 }}>
            <Text className="text-sm leading-5" style={{ color: secondaryTextColor }}>
              {healthPermissionDisclosureText(provider)}
            </Text>
            <Text className="text-sm leading-5 mt-3" style={{ color: secondaryTextColor }}>
              Continue to choose whether to allow these read-only permissions in {providerLabel}.
              You can deny them there, or cancel now.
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
              accessibilityLabel={`Continue to ${providerLabel}`}
            >
              <Text className="text-white font-semibold">Continue</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
