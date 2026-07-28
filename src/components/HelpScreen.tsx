import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';

interface HelpScreenProps {
  onBack?: () => void;
}

interface HelpSection {
  title: string;
  description: string;
  steps?: string[];
}

const HELP_SECTIONS: HelpSection[] = [
  {
    title: 'How Calorie Tracker works',
    description:
      'Your daily diary compares food energy with your calorie target. Exercise calories are added back to the amount remaining. Your diary, custom foods, targets, and preferences stay on this device unless you export a backup or enable a sync service.',
  },
  {
    title: 'Log food and drinks',
    description:
      'Use the Diary for meals you eat today or on another date. Food entries include energy and, when available, protein, carbohydrates, and fat.',
    steps: [
      'Open Diary and choose Breakfast, Lunch, Dinner, or Snacks.',
      'Search the food library, scan a product barcode, or choose Quick add for an energy-only entry.',
      'Choose the serving and amount, then add it to the diary. Tap an existing entry to edit or remove it.',
    ],
  },
  {
    title: 'Repeat common meals',
    description:
      'Recent foods, favourites, suggestions, and meal templates reduce repeated typing. Meal templates save a group of foods and their serving amounts for reuse.',
    steps: [
      'From Diary, open the add menu and choose Quick add meal to log a recent meal again.',
      'To build a reusable group, open the meal template area, name the template, add foods, and save it.',
      'Select a saved template when adding food to log the full group at once.',
    ],
  },
  {
    title: 'Track exercise',
    description:
      'Exercise entries record calories burned. They increase the daily amount remaining, so the diary shows food intake in the context of activity.',
    steps: [
      'Open the Diary add menu and choose Add exercise.',
      'Enter the activity, duration, and calories burned, then save.',
      'You can also connect a supported health service in Settings to import active calories.',
    ],
  },
  {
    title: 'Review progress',
    description:
      'Diary summary pages show daily and seven-day energy and macro information. History provides weekly summaries and longer trends based on entries stored on your device.',
    steps: [
      'Use the date controls in Diary to review or log another day.',
      'Swipe the calorie summary on Diary for the weekly average and nutrition breakdown.',
      'Open History to compare days, move between weeks, and review trends.',
    ],
  },
  {
    title: 'Set goals and preferences',
    description:
      'Settings controls your daily calorie target, optional macro targets, units, measurement system, theme, food country, reminders, and connected services.',
    steps: [
      'Open Settings and enter a daily calorie target, or use the target calculator.',
      'Optionally set protein, carbohydrate, and fat targets in grams or percentages.',
      'Choose display and food preferences; changes apply throughout the app.',
    ],
  },
  {
    title: 'Manage and protect your data',
    description:
      'Core tracking works offline and does not require an account. Use export to create a portable backup before changing devices or clearing app data. Import can merge a backup or replace local data; replace only when you intend to overwrite it.',
  },
];

export function HelpScreen({ onBack }: HelpScreenProps) {
  const { isDark } = useResolvedTheme();
  const backgroundColor = isDark ? '#111827' : '#f9fafb';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#e5e7eb',
  };
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const bodyColor = isDark ? '#d1d5db' : '#4b5563';
  const mutedColor = isDark ? '#9ca3af' : '#6b7280';

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor }} testID="help-screen">
      <ScrollView className="flex-1" contentContainerClassName="px-6 pt-6 pb-8">
        <View className="flex-row items-center mb-5">
          {onBack ? (
            <Pressable
              onPress={onBack}
              className="rounded-xl px-3 py-2 mr-3 border"
              style={cardStyle}
              accessibilityRole="button"
              accessibilityLabel="Back to settings"
            >
              <Text className="font-semibold" style={{ color: titleColor }}>
                Back
              </Text>
            </Pressable>
          ) : null}
          <Text className="text-2xl font-bold flex-1" style={{ color: titleColor }}>
            Help & guides
          </Text>
        </View>

        <Text className="text-sm mb-5" style={{ color: mutedColor }}>
          Learn the basics, understand your numbers, and find the quickest way to common actions.
        </Text>

        {HELP_SECTIONS.map((section) => (
          <View key={section.title} className="rounded-2xl px-4 py-4 mb-4 border" style={cardStyle}>
            <Text className="text-base font-semibold mb-2" style={{ color: titleColor }}>
              {section.title}
            </Text>
            <Text className="text-sm leading-5" style={{ color: bodyColor }}>
              {section.description}
            </Text>
            {section.steps?.map((step, index) => (
              <View key={step} className="flex-row mt-3">
                <View
                  className="w-6 h-6 rounded-full items-center justify-center mr-3"
                  style={{ backgroundColor: isDark ? '#065f46' : '#d1fae5' }}
                >
                  <Text
                    className="text-xs font-bold"
                    style={{ color: isDark ? '#a7f3d0' : '#047857' }}
                  >
                    {index + 1}
                  </Text>
                </View>
                <Text className="text-sm leading-5 flex-1" style={{ color: bodyColor }}>
                  {step}
                </Text>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
