import { router } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useSettingsNavigation } from '@/hooks/useSettingsNavigation';

const sections = [
  {
    title: 'When foods need review',
    text: '“Review backup foods” appears before a restore changes local data when a food from an installed database is missing, its calories or macros differ, or its database version differs. Older backups or foods with unknown versions may also need review because their nutrition cannot be verified. Review the food names and reasons in the alert. Custom foods included in the backup restore normally.',
  },
  {
    title: 'Before restoring',
    text: 'Export your current data first and keep the original backup file. Open Manage food databases below and check that the bundled foods and any branded country databases used by the backup are installed. Install the matching version if it is available, then try restoring again. Installing the latest version does not guarantee a match; older backups may still need review even after installation. These choices apply to both file and cloud restores, and you choose again for each attempt.',
  },
  {
    title: 'Abort restore',
    text: 'Choose this if you want to check or install food databases first, or are unsure about the differences. The restore stops before making changes: your local diary, saved meals, and favourites stay as they are. A cloud restore does not upload a replacement backup after you abort.',
  },
  {
    title: 'Skip affected foods',
    text: 'Choose this only if you are comfortable leaving out the affected records. Their incoming diary entries, saved-meal items, favourites, and hidden recent-food choices are omitted. Saved meals remain, but may be empty if all their items were affected. Unaffected backup records still restore. Merge keeps existing local diary and saved-meal records; restored preferences, including the favourites list, can replace local preferences. Replace removes your current records and restores only the records left after skipping.',
  },
  {
    title: 'Use installed nutrition',
    text: 'Choose this if you accept the nutrition currently installed on this device. Incoming diary entries, saved-meal items, and favourites keep their food links and use the installed food data. Calories, macros, and historical totals may change. This option is available only when every affected food exists on this device; it cannot recover a missing food.',
  },
  {
    title: 'Keep a separate backup',
    text: 'This review only prevents silent substitution of food nutrition. It does not guarantee against loss of user data or recover old nutrition. Skipping deliberately leaves records out, and replacing local data removes current records. Keep a separate backup before restoring and check your diary, saved meals, and favourites afterwards.',
  },
];

export default function BackupFoodsHelpRoute() {
  const { isDark } = useResolvedTheme();
  const openSettings = useSettingsNavigation();
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#e5e7eb',
  };

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor: isDark ? '#111827' : '#f9fafb' }}
      testID="backup-foods-help-screen"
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
          Review backup foods
        </Text>
        {sections.map(({ title, text }) => (
          <View key={title} className="rounded-2xl border p-4 mb-4" style={cardStyle}>
            <Text className="text-base font-semibold mb-2" style={{ color: titleColor }}>
              {title}
            </Text>
            <Text className="text-sm leading-6" style={{ color: isDark ? '#d1d5db' : '#4b5563' }}>
              {text}
            </Text>
          </View>
        ))}
        <Pressable
          onPress={() => openSettings('/settings/data-sources')}
          accessibilityRole="link"
          accessibilityLabel="Manage food databases"
          className="self-start py-3"
        >
          <Text className="text-sm font-semibold text-emerald-700 dark:text-emerald-300 underline">
            Manage food databases →
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
