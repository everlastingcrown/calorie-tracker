import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HealthDisclaimer } from '@/components/HealthDisclaimer';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useOnboardingStore } from '@/stores/onboardingStore';

export default function HealthDisclaimerScreen() {
  const { isDark } = useResolvedTheme();
  const acceptHealthDisclaimer = useOnboardingStore((state) => state.acceptHealthDisclaimer);
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);

  const backgroundColor = isDark ? '#111827' : '#f9fafb';
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const bodyColor = isDark ? '#d1d5db' : '#4b5563';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#e5e7eb',
  };

  const handleContinue = async () => {
    if (!accepted || saving) return;
    setSaving(true);
    try {
      await acceptHealthDisclaimer();
      router.replace('/(tabs)');
    } catch {
      Alert.alert('Could not save acceptance', 'Try again to continue using Calorie Tracker.');
      setSaving(false);
    }
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor }}
      accessibilityLabel="Health disclaimer update"
    >
      <ScrollView contentContainerClassName="flex-grow px-5 py-8 justify-center">
        <View className="w-full max-w-2xl self-center">
          <Text className="text-3xl font-bold" style={{ color: titleColor }}>
            Please review our health disclaimer
          </Text>
          <Text className="text-base mt-3 mb-6" style={{ color: bodyColor }}>
            The health disclaimer has been updated. Review and accept the current version before
            continuing.
          </Text>

          <View
            className="rounded-2xl border px-5 py-5"
            style={cardStyle}
            testID="health-disclaimer-reprompt-card"
          >
            <HealthDisclaimer accepted={accepted} isDark={isDark} onAcceptedChange={setAccepted} />
          </View>

          <Pressable
            onPress={() => void handleContinue()}
            disabled={!accepted || saving}
            className="mt-6 rounded-xl px-4 py-4 items-center"
            style={{ backgroundColor: !accepted || saving ? '#9ca3af' : '#059669' }}
            accessibilityRole="button"
            accessibilityLabel="Accept updated health disclaimer and continue"
            accessibilityHint={
              accepted ? undefined : 'Accept the health disclaimer before continuing'
            }
          >
            <Text className="text-white font-semibold text-base">
              {saving ? 'Saving...' : 'Accept and continue'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
