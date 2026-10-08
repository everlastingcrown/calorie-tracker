import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, type LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';

export type HelpRoute =
  | '/'
  | '/history'
  | '/settings/display'
  | '/settings/goals'
  | '/settings/diary'
  | '/settings/sync'
  | '/settings/integrations'
  | '/settings/about'
  | '/settings/health-sync-help'
  | '/settings/backup-foods-help'
  | '/settings/data-sources';

interface HelpScreenProps {
  onBack?: () => void;
  onNavigate?: (route: HelpRoute) => void;
  onReplayDiaryTutorial?: () => void;
}

export interface HelpEntry {
  feature: string;
  title: string;
  description: string;
  action?: { label: string; route: HelpRoute };
}

export interface HelpCategory {
  id: 'diary' | 'foods' | 'goals' | 'sync-data' | 'settings-privacy';
  title: string;
  summary: string;
  entries: HelpEntry[];
}

export const HELP_CATEGORIES: HelpCategory[] = [
  {
    id: 'diary',
    title: 'Diary',
    summary: 'Log food and exercise, repeat meals, and move between days.',
    entries: [
      {
        feature: 'food-logging',
        title: 'Log food and drinks',
        description:
          'Choose a meal, then search, scan, create a food, or use Quick Add. Tap a logged item to edit or delete it.',
        action: { label: 'Open Diary', route: '/' },
      },
      {
        feature: 'quick-add-shortcuts',
        title: 'Quick Add shortcuts',
        description: 'Log a recent or favourite food with its last serving. Choose the meal first.',
        action: { label: 'Open Diary', route: '/' },
      },
      {
        feature: 'saved-meals',
        title: 'Saved Meals',
        description: 'Save a group of foods, adjust its servings, and log it again later.',
        action: { label: 'Open Diary', route: '/' },
      },
      {
        feature: 'eat-again',
        title: 'Eat Again',
        description: 'Repeat a recent meal after changing its quantities or destination meal.',
        action: { label: 'Open Diary', route: '/' },
      },
      {
        feature: 'exercise',
        title: 'Exercise and remaining calories',
        description:
          'Add calories burned from the Diary add menu. This increases your remaining calories for the day.',
        action: { label: 'Open Diary', route: '/' },
      },
      {
        feature: 'diary-navigation',
        title: 'Dates and diary sections',
        description:
          'Use the date controls to review another day. Collapse sections you do not need.',
        action: { label: 'Open Diary', route: '/' },
      },
    ],
  },
  {
    id: 'foods',
    title: 'Foods',
    summary: 'Find reliable food data and manage offline sources.',
    entries: [
      {
        feature: 'food-search',
        title: 'Search, servings, and favourites',
        description:
          'Search installed foods, review serving units and data quality, or save favourites. Barcode search also uses installed data.',
        action: { label: 'Open Diary', route: '/' },
      },
      {
        feature: 'custom-foods',
        title: 'Create custom foods',
        description:
          'When a food is missing, create it with calories and optional macros. Custom foods remain available for future diary entries.',
        action: { label: 'Open Diary', route: '/' },
      },
      {
        feature: 'branded-databases',
        title: 'Branded food databases',
        description:
          'Download an optional country database for broader offline search. You can switch versions or remove it later.',
        action: { label: 'Manage food databases', route: '/settings/data-sources' },
      },
    ],
  },
  {
    id: 'goals',
    title: 'Goals & insights',
    summary: 'Set targets and understand daily, weekly, and longer-term progress.',
    entries: [
      {
        feature: 'calorie-targets',
        title: 'Calorie and macro targets',
        description:
          'Set a daily calorie target or estimate one from body metrics. Optional protein, carbohydrate, and fat targets support grams or percentages.',
        action: { label: 'Open target settings', route: '/settings/goals' },
      },
      {
        feature: 'nutrition-summary',
        title: 'Daily and weekly nutrition',
        description:
          'Swipe the Diary summary to see calorie or macro progress and seven-day averages. Missing macro data is shown as unknown rather than estimated.',
        action: { label: 'Open Diary', route: '/' },
      },
      {
        feature: 'history-trends',
        title: 'History, trends, and planning',
        description:
          'History compares days and weeks, charts longer trends, and can copy a privacy-conscious planning prompt for use with an AI tool you choose.',
        action: { label: 'Open History', route: '/history' },
      },
    ],
  },
  {
    id: 'sync-data',
    title: 'Sync & data',
    summary: 'Import activity, move your records, and understand what stays local.',
    entries: [
      {
        feature: 'health-connect',
        title: 'Apple Health and Health Connect',
        description:
          'On iOS, connect Apple Health; on supported Android devices, connect Health Connect. Choose one upstream source—or all sources—for calorie burn. Sync runs automatically and can be started manually.',
        action: { label: 'Open sync settings', route: '/settings/integrations' },
      },
      {
        feature: 'health-sync-refresh',
        title: 'Health sync frequency and refresh',
        description:
          'Learn when calories refresh, why recently synced data can still be old, and how to refresh Garmin or Google Fit data through Health Connect.',
        action: { label: 'Read the health sync guide', route: '/settings/health-sync-help' },
      },
      {
        feature: 'cloud-sync',
        title: 'Cloud sync',
        description:
          'Back up app data to Google Drive on supported devices. Sync warns you before replacing a changed backup.',
        action: { label: 'Open sync settings', route: '/settings/sync' },
      },
      {
        feature: 'json-backup',
        title: 'Manual backup and restore',
        description:
          'Export a portable JSON backup before changing devices or clearing app data. Import can merge records or replace local data.',
        action: { label: 'Open data settings', route: '/settings/sync' },
      },
      {
        feature: 'backup-food-review',
        title: 'Review backup foods',
        description:
          'Before restoring, learn why some foods need review and how each choice affects your diary, saved meals, and favourites.',
        action: { label: 'Read the backup foods guide', route: '/settings/backup-foods-help' },
      },
      {
        feature: 'csv-export',
        title: 'History CSV export',
        description:
          'Export daily consumed, exercise, and net calories for all dates or a chosen range from History.',
        action: { label: 'Open History export', route: '/history' },
      },
    ],
  },
  {
    id: 'settings-privacy',
    title: 'Settings & privacy',
    summary: 'Personalise the app while keeping control of your data.',
    entries: [
      {
        feature: 'display-preferences',
        title: 'Units, theme, and food country',
        description:
          'Choose calories or kilojoules, metric or imperial measurements, light or dark theme, and the country used to prioritise food sources.',
        action: { label: 'Open display settings', route: '/settings/display' },
      },
      {
        feature: 'diary-flags',
        title: 'Diary category controls',
        description: 'Show or hide diary sections and Eat Again suggestions without deleting data.',
        action: { label: 'Open diary settings', route: '/settings/diary' },
      },
      {
        feature: 'meal-preferences',
        title: 'Meal times and reminders',
        description:
          'Set local-time ranges for automatic meal selection. On mobile, an optional daily reminder can prompt you at the time you choose.',
        action: { label: 'Open diary settings', route: '/settings/diary' },
      },
      {
        feature: 'android-widget',
        title: 'Android home-screen widget',
        description:
          'Add the Calorie Tracker widget from the Android widget picker to see today’s intake, burn, and remaining calories at a glance.',
      },
      {
        feature: 'local-privacy',
        title: 'Local-first privacy',
        description:
          'Core tracking works offline without an account. Your records stay on this device unless you export them or connect a sync service; connections can be revoked in Settings.',
        action: { label: 'Open privacy settings', route: '/settings/about' },
      },
    ],
  },
];

export function HelpScreen({ onBack, onNavigate, onReplayDiaryTutorial }: HelpScreenProps) {
  const { isDark } = useResolvedTheme();
  const scrollRef = useRef<ScrollView>(null);
  const sectionOffsets = useRef<Partial<Record<HelpCategory['id'], number>>>({});
  const [expandedSections, setExpandedSections] = useState<HelpCategory['id'][]>(['diary']);
  const backgroundColor = isDark ? '#111827' : '#f9fafb';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#e5e7eb',
  };
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const bodyColor = isDark ? '#d1d5db' : '#4b5563';
  const mutedColor = isDark ? '#9ca3af' : '#6b7280';

  function toggleSection(id: HelpCategory['id']) {
    setExpandedSections((current) =>
      current.includes(id) ? current.filter((sectionId) => sectionId !== id) : [...current, id]
    );
  }

  function jumpToSection(id: HelpCategory['id']) {
    setExpandedSections((current) => (current.includes(id) ? current : [...current, id]));
    const y = sectionOffsets.current[id];
    if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - 12), animated: true });
  }

  function recordSectionOffset(id: HelpCategory['id'], event: LayoutChangeEvent) {
    sectionOffsets.current[id] = event.nativeEvent.layout.y;
  }

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor }} testID="help-screen">
      <ScrollView ref={scrollRef} className="flex-1" contentContainerClassName="px-6 pt-6 pb-8">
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

        <Text className="text-sm mb-4" style={{ color: mutedColor }}>
          Choose a topic to learn more or open its screen.
        </Text>

        {onReplayDiaryTutorial ? (
          <Pressable
            onPress={onReplayDiaryTutorial}
            className="mb-5 rounded-2xl border px-4 py-4"
            style={cardStyle}
            accessibilityRole="button"
            accessibilityLabel="Replay diary tutorial"
          >
            <Text className="text-base font-semibold" style={{ color: titleColor }}>
              Replay the Diary tutorial
            </Text>
            <Text className="mt-1 text-sm leading-5" style={{ color: bodyColor }}>
              Review adding food, daily targets, the radial menu, History, and Settings.
            </Text>
          </Pressable>
        ) : null}

        <View className="flex-row flex-wrap mb-4" accessibilityLabel="Help topics">
          {HELP_CATEGORIES.map((category) => (
            <Pressable
              key={category.id}
              onPress={() => jumpToSection(category.id)}
              className="rounded-full border px-3 py-2 mr-2 mb-2"
              style={cardStyle}
              accessibilityRole="link"
              accessibilityLabel={`Jump to ${category.title}`}
            >
              <Text className="text-sm font-semibold" style={{ color: titleColor }}>
                {category.title}
              </Text>
            </Pressable>
          ))}
        </View>

        {HELP_CATEGORIES.map((category) => {
          const expanded = expandedSections.includes(category.id);
          return (
            <View
              key={category.id}
              onLayout={(event) => recordSectionOffset(category.id, event)}
              className="rounded-2xl mb-4 border overflow-hidden"
              style={cardStyle}
              testID={`help-category-${category.id}`}
            >
              <Pressable
                onPress={() => toggleSection(category.id)}
                className="px-4 py-4 flex-row items-center"
                accessibilityRole="button"
                accessibilityLabel={`${expanded ? 'Collapse' : 'Expand'} ${category.title} help`}
                accessibilityState={{ expanded }}
              >
                <View className="flex-1 pr-3">
                  <Text className="text-base font-semibold mb-1" style={{ color: titleColor }}>
                    {category.title}
                  </Text>
                  <Text className="text-xs leading-5" style={{ color: mutedColor }}>
                    {category.summary}
                  </Text>
                </View>
                <Text className="text-xl font-semibold" style={{ color: mutedColor }}>
                  {expanded ? '−' : '+'}
                </Text>
              </Pressable>

              {expanded ? (
                <View className="border-t px-4 pb-1" style={{ borderColor: cardStyle.borderColor }}>
                  {category.entries.map((entry, index) => (
                    <View
                      key={entry.feature}
                      className={index > 0 ? 'border-t py-4' : 'py-4'}
                      style={index > 0 ? { borderColor: cardStyle.borderColor } : undefined}
                      testID={`help-feature-${entry.feature}`}
                    >
                      <Text className="text-sm font-semibold mb-1" style={{ color: titleColor }}>
                        {entry.title}
                      </Text>
                      <Text className="text-sm leading-5" style={{ color: bodyColor }}>
                        {entry.description}
                      </Text>
                      {entry.action && onNavigate ? (
                        <Pressable
                          onPress={() => onNavigate(entry.action!.route)}
                          className="self-start mt-2 rounded-lg border px-3 py-2"
                          style={{ borderColor: isDark ? '#10b981' : '#059669' }}
                          accessibilityRole="link"
                          accessibilityLabel={entry.action.label}
                        >
                          <Text
                            className="text-sm font-semibold"
                            style={{ color: isDark ? '#6ee7b7' : '#047857' }}
                          >
                            {entry.action.label} →
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}
