import { Linking, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { SettingsSectionStyles } from './settingsStyles';
import { OPEN_SOURCE_REPOSITORY_ENABLED, PRIVACY_POLICY_URL } from './settingsOptions';

const OPEN_SOURCE_REPO_URL = 'https://github.com/everlastingcrown/calorie-tracker';
const OPEN_SOURCE_RELEASE_MESSAGE =
  'The repository will be available when the app is released to production.';

type AboutSectionProps = Pick<
  SettingsSectionStyles,
  'cardStyle' | 'cardTitleStyle' | 'sectionTitleStyle'
>;

export function AboutSection({ cardStyle, cardTitleStyle, sectionTitleStyle }: AboutSectionProps) {
  return (
    <>
      <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
        About
      </Text>
      <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
        <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
          Help & guides
        </Text>
        <Text className="text-xs text-gray-400 mb-3">
          Learn how tracking works and follow guides for common actions.
        </Text>
        <Pressable
          onPress={() => router.push('/settings/help')}
          className="bg-emerald-500 rounded-xl py-3 px-5 items-center mb-4"
          accessibilityRole="button"
          accessibilityLabel="Open help and guides"
        >
          <Text className="text-white font-semibold text-base">Open help & guides</Text>
        </Pressable>
        <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
          Privacy policy
        </Text>
        <Text className="text-xs text-gray-400 mb-3">
          Read how Calorie Tracker handles local, health, and backup data.
        </Text>
        <Pressable
          onPress={() => Linking.openURL(PRIVACY_POLICY_URL)}
          className="bg-blue-600 rounded-xl py-3 px-5 items-center mb-4"
          accessibilityRole="link"
          accessibilityLabel="Open privacy policy"
        >
          <Text className="text-white font-semibold text-base">Open privacy policy</Text>
        </Pressable>
        <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
          AI-assisted development
        </Text>
        <Text className="text-xs text-gray-400 mb-4">
          AI tools were used to help develop this app. All contributions remain subject to human
          review and testing.
        </Text>
        <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
          Open source
        </Text>
        <Text className="text-xs text-gray-400 mb-3">View the project source code.</Text>
        <Pressable
          onPress={
            OPEN_SOURCE_REPOSITORY_ENABLED ? () => Linking.openURL(OPEN_SOURCE_REPO_URL) : undefined
          }
          disabled={!OPEN_SOURCE_REPOSITORY_ENABLED}
          className={`rounded-xl py-3 px-5 items-center ${
            OPEN_SOURCE_REPOSITORY_ENABLED
              ? 'bg-gray-900'
              : 'bg-gray-200 dark:bg-gray-700 opacity-60'
          }`}
          accessibilityRole="link"
          accessibilityLabel="Open source repository"
          accessibilityHint={
            OPEN_SOURCE_REPOSITORY_ENABLED ? undefined : OPEN_SOURCE_RELEASE_MESSAGE
          }
          accessibilityState={{ disabled: !OPEN_SOURCE_REPOSITORY_ENABLED }}
        >
          <Text
            className={`font-semibold text-base ${
              OPEN_SOURCE_REPOSITORY_ENABLED ? 'text-white' : 'text-gray-500 dark:text-gray-400'
            }`}
          >
            Open source repository
          </Text>
        </Pressable>
        {!OPEN_SOURCE_REPOSITORY_ENABLED ? (
          <Text className="text-xs text-gray-400 mt-2">{OPEN_SOURCE_RELEASE_MESSAGE}</Text>
        ) : null}
      </View>
    </>
  );
}
