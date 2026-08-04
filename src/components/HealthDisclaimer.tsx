import { Pressable, Text, View } from 'react-native';

export const HEALTH_DISCLAIMER_TEXT =
  'Calorie Tracker provides estimates and general information only. It is not medical advice or a substitute for care from a qualified healthcare professional. You are responsible for your health, nutrition, exercise, and other choices. Using the app, including relying on calorie targets or imported data, may affect your health. To the fullest extent permitted by law, you use the app at your own risk, and its developers are not responsible for health decisions or outcomes resulting from its use. Consult a qualified healthcare professional before making changes, especially if you have a medical condition. In an emergency, contact local emergency services.';

interface HealthDisclaimerProps {
  accepted?: boolean;
  isDark: boolean;
  onAcceptedChange?: (accepted: boolean) => void;
}

export function HealthDisclaimer({
  accepted = false,
  isDark,
  onAcceptedChange,
}: HealthDisclaimerProps) {
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const bodyColor = isDark ? '#d1d5db' : '#4b5563';

  return (
    <View accessibilityLabel="Health disclaimer">
      <Text className="text-xl font-bold" style={{ color: titleColor }} accessibilityRole="header">
        Health disclaimer
      </Text>
      <Text className="text-sm mt-2" style={{ color: bodyColor }}>
        {HEALTH_DISCLAIMER_TEXT}
      </Text>
      {onAcceptedChange ? (
        <Pressable
          onPress={() => onAcceptedChange(!accepted)}
          className="mt-4 flex-row items-start"
          accessibilityRole="checkbox"
          accessibilityLabel="Accept health disclaimer"
          accessibilityHint="Required to finish setup"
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
            I have read and accept this health disclaimer.
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
