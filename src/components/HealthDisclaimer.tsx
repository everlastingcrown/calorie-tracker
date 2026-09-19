import { Pressable, Text, View } from 'react-native';

export const HEALTH_DISCLAIMER_TEXT =
  'Calorie Tracker provides estimates and general information only. It is not medical advice or a substitute for care from a qualified healthcare professional. You are responsible for your health, nutrition, exercise, and other choices. Using the app, including relying on calorie targets or imported data, may affect your health. To the fullest extent permitted by law, you use the app at your own risk, and its developers are not responsible for health decisions or outcomes resulting from its use. Consult a qualified healthcare professional before making changes, especially if you have a medical condition. In an emergency, contact local emergency services.';

interface HealthDisclaimerProps {
  accepted?: boolean;
  acceptanceAccessibilityHint?: string;
  acceptanceAccessibilityLabel?: string;
  acceptanceText?: string;
  accessibilityLabel?: string;
  body?: string;
  isDark: boolean;
  onAcceptedChange?: (accepted: boolean) => void;
  title?: string;
}

export function HealthDisclaimer({
  accepted = false,
  acceptanceAccessibilityHint = 'Required to continue',
  acceptanceAccessibilityLabel = 'Accept health disclaimer',
  acceptanceText = 'I have read and accept this health disclaimer.',
  accessibilityLabel = 'Health disclaimer',
  body = HEALTH_DISCLAIMER_TEXT,
  isDark,
  onAcceptedChange,
  title = 'Health disclaimer',
}: HealthDisclaimerProps) {
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const bodyColor = isDark ? '#d1d5db' : '#4b5563';

  return (
    <View accessibilityLabel={accessibilityLabel}>
      <Text className="text-xl font-bold" style={{ color: titleColor }} accessibilityRole="header">
        {title}
      </Text>
      <Text className="text-sm mt-2" style={{ color: bodyColor }}>
        {body}
      </Text>
      {onAcceptedChange ? (
        <Pressable
          onPress={() => onAcceptedChange(!accepted)}
          className="mt-4 flex-row items-start"
          accessibilityRole="checkbox"
          accessibilityLabel={acceptanceAccessibilityLabel}
          accessibilityHint={acceptanceAccessibilityHint}
          accessibilityState={{ checked: accepted }}
        >
          <View
            className="h-6 w-6 rounded border items-center justify-center mr-3"
            style={{
              backgroundColor: accepted ? '#059669' : 'transparent',
              borderColor: accepted ? '#059669' : isDark ? '#9ca3af' : '#6b7280',
            }}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {accepted ? <Text className="text-white font-bold">✓</Text> : null}
          </View>
          <Text className="text-sm flex-1" style={{ color: bodyColor }}>
            {acceptanceText}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
