import { Ionicons } from '@expo/vector-icons';
import { type Href } from 'expo-router';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSettingsNavigation } from '@/hooks/useSettingsNavigation';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { getSettingsDescriptions } from './settingsDescriptions';

const settingsDescriptions = getSettingsDescriptions(Platform.OS);

const SETTINGS_SECTIONS: Array<{
  title: string;
  description: string;
  icon: keyof typeof Ionicons.glyphMap;
  route: Href;
}> = [
  {
    title: 'Display & food',
    description: 'Units, theme, country, and food databases',
    icon: 'color-palette-outline',
    route: '/settings/display',
  },
  {
    title: 'Goals & targets',
    description: 'Daily calorie and macro targets',
    icon: 'flag-outline',
    route: '/settings/goals',
  },
  {
    title: 'Diary',
    description: 'Categories, meal times, and reminders',
    icon: 'book-outline',
    route: '/settings/diary',
  },
  {
    title: 'Sync & backup',
    description: settingsDescriptions.sync,
    icon: 'cloud-upload-outline',
    route: '/settings/sync',
  },
  {
    title: 'Integrations',
    description: settingsDescriptions.integrations,
    icon: 'link-outline',
    route: '/settings/integrations',
  },
  {
    title: 'Help & guides',
    description: 'Guides for tracking and common actions',
    icon: 'help-circle-outline',
    route: '/settings/help',
  },
  {
    title: 'About, privacy & data',
    description: 'Legal, privacy, and data controls',
    icon: 'information-circle-outline',
    route: '/settings/about',
  },
];

export function SettingsIndexScreen() {
  const { isDark } = useResolvedTheme();
  const openSettings = useSettingsNavigation();
  const backgroundColor = isDark ? '#111827' : '#f9fafb';
  const cardColor = isDark ? '#1f2937' : '#ffffff';
  const borderColor = isDark ? '#374151' : '#e5e7eb';
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const secondaryColor = isDark ? '#9ca3af' : '#6b7280';

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor }} testID="settings-index-screen">
      <ScrollView className="flex-1" contentContainerClassName="px-5 pt-6 pb-8">
        <Text className="text-2xl font-bold mb-1" style={{ color: titleColor }}>
          Settings
        </Text>
        <Text className="text-sm mb-5" style={{ color: secondaryColor }}>
          Choose a section.
        </Text>

        <View className="rounded-2xl border overflow-hidden" style={{ borderColor }}>
          {SETTINGS_SECTIONS.map((section, index) => (
            <Pressable
              key={section.title}
              onPress={() => openSettings(section.route)}
              className="flex-row items-center px-4 py-4"
              style={{
                backgroundColor: cardColor,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: borderColor,
              }}
              accessibilityRole="button"
              accessibilityLabel={`Open ${section.title} settings`}
            >
              <Ionicons name={section.icon} size={24} color="#10b981" />
              <View className="flex-1 mx-3">
                <Text className="text-base font-semibold" style={{ color: titleColor }}>
                  {section.title}
                </Text>
                <Text className="text-xs mt-1" style={{ color: secondaryColor }}>
                  {section.description}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={secondaryColor} />
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
