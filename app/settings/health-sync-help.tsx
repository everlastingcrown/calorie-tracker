import { router } from 'expo-router';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useSettingsNavigation } from '@/hooks/useSettingsNavigation';

const sections = [
  {
    title: 'When calories refresh',
    text: 'Health Connect (Android) and Apple Health (iOS) refresh when you open Calorie Tracker or return to it. A timer also tries every 10 minutes while the app is running. Your phone can pause the app in the background, so this is not a guaranteed background schedule. Connect the service and allow calorie access first. Health sync is unavailable on web.',
  },
  {
    title: 'Google Fit, Garmin, and other source apps',
    text: 'Calorie Tracker does not connect directly to Google Fit or Garmin. On Android, it reads the calories those apps share with Health Connect. Each source app decides when to share; there is no separate Google Fit or Garmin timer here. A source app may need to be opened and synced before fresh data reaches Health Connect. On iOS, source apps share through Apple Health instead.',
  },
  {
    title: 'What Sync Now refreshes',
    text: 'Go to Settings → Integrations → Sync Now to read again immediately, without waiting for the timer. It checks today and the previous 29 days. Automatic refresh always checks today, but may skip older days whose total calories were already imported. Use Sync Now for late changes to an older day, or the refresh button beside a connected health entry in the Diary for that day.',
  },
  {
    title: 'Why a recent sync can show old data',
    text: '“Last synced” tells you when Calorie Tracker read the available data, not when your watch or source app last updated it. Sync Now cannot make another app send new records. This app imports calorie burn, not steps or weight. A fresh step count or weight reading in Health Connect does not mean fresh calorie records are available.',
  },
  {
    title: 'Refresh Health Connect: start at the source',
    text: '1. Open the app that records your activity, such as Garmin Connect. If you use a watch, sync it there and wait for the sync to finish. Check that the expected calories and date appear.\n\n2. Make sure that app shares with Health Connect. For Garmin, look under Settings → Connected Apps → Health Connect. Garmin sharing requires Android 14 or later and sends data after a successful device sync. Opening Garmin alone may not be enough; complete the watch sync. Menu names can vary.\n\n3. In Android Settings, search for Health Connect. Open App permissions. Allow your source app to write calorie data and Calorie Tracker to read active and total calories burned. “Write” means save data; “read” means view it.\n\n4. In Health Connect, open Data and access → Activity, then Active calories burned or Total calories burned. Check the date, source app, and newest records. Labels may differ on your phone.\n\n5. Return to Calorie Tracker → Settings → Integrations. Check Calorie source matches the app you just refreshed (or All sources), then tap Sync Now. Wait for the result and check the same day in the Diary.',
  },
  {
    title: 'Find where the update stopped',
    text: 'Missing or old in the source app? Sync the watch or device there first.\n\nFresh in the source app but missing or old in Health Connect? Check that source app’s sharing and write permissions, then sync it again. Repeating Sync Now here will keep reading the same old records.\n\nFresh calorie records in Health Connect but missing here? Check Calorie Tracker’s read permissions, selected Calorie source, and Diary date, then tap Sync Now. If an error appears, follow its message and retry. If it still fails, report the date, source app, and error text; avoid sharing private health records.\n\nOn iOS, use the Health app to check the calorie records and Calorie Tracker’s access, then return here and sync.',
  },
  {
    title: 'If calorie totals differ',
    text: 'Compare the same date and source. Active calories cover movement; total calories also include energy used at rest. Calorie Tracker prefers total calories when available and adjusts them against your calorie target, so the Diary’s remaining-calorie adjustment can differ from the raw total in Health Connect. Tap the health entry in the Diary to see the calculation.',
  },
];

export default function HealthSyncHelpRoute() {
  const { isDark } = useResolvedTheme();
  const openSettings = useSettingsNavigation();
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const bodyColor = isDark ? '#d1d5db' : '#4b5563';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#e5e7eb',
  };

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: isDark ? '#111827' : '#f9fafb' }}
      testID="health-sync-help-screen"
    >
      <ScrollView className="flex-1" contentContainerClassName="px-6 pt-6 pb-8">
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back to previous screen"
          className="self-start rounded-xl px-3 py-2 mb-5 border"
          style={cardStyle}
        >
          <Text className="font-semibold" style={{ color: titleColor }}>
            Back
          </Text>
        </Pressable>
        <Text className="text-2xl font-bold mb-5" style={{ color: titleColor }}>
          Health sync frequency and refresh
        </Text>
        <View className="rounded-2xl border p-4 mb-4" style={cardStyle}>
          <Text className="text-base font-semibold mb-3" style={{ color: titleColor }}>
            Follow the calories
          </Text>
          {[
            ['Garmin Connect (or another source app)', 'Sync your watch or device here first.'],
            ['↓ Shares calorie records with Health Connect', 'Check that fresh records arrived.'],
            ['↓ Calorie Tracker reads Health Connect', 'Tap Sync Now to read those records.'],
          ].map(([label, caption]) => (
            <View key={label} className="mb-3">
              <Text className="text-sm font-semibold" style={{ color: titleColor }}>
                {label}
              </Text>
              <Text className="text-sm leading-6" style={{ color: bodyColor }}>
                {caption}
              </Text>
            </View>
          ))}
        </View>
        {sections.map(({ title, text }) => (
          <View key={title} className="rounded-2xl border p-4 mb-4" style={cardStyle}>
            <Text className="text-base font-semibold mb-2" style={{ color: titleColor }}>
              {title}
            </Text>
            <Text className="text-sm leading-6" style={{ color: bodyColor }}>
              {text}
            </Text>
          </View>
        ))}
        <Pressable
          onPress={() => openSettings('/settings/integrations')}
          accessibilityRole="link"
          accessibilityLabel="Open health integrations"
          className="self-start py-3"
        >
          <Text className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 underline">
            Open health integrations →
          </Text>
        </Pressable>
        <Pressable
          onPress={() =>
            void Linking.openURL('https://support.garmin.com/en-GB/?faq=JToBEy0jfe6pIygark2Ui5')
          }
          accessibilityRole="link"
          accessibilityLabel="Garmin Health Connect sharing help (opens browser)"
          className="self-start py-3"
        >
          <Text className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 underline">
            Garmin Health Connect sharing help (online) →
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
