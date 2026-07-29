import { Linking, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { SettingsSectionStyles } from './settingsStyles';

const OPEN_SOURCE_REPO_URL = 'https://github.com/everlastingcrown/calorie-tracker';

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
          onPress={() => Linking.openURL(OPEN_SOURCE_REPO_URL)}
          className="bg-gray-900 rounded-xl py-3 px-5 items-center"
          accessibilityRole="link"
          accessibilityLabel="Open source repository"
        >
          <Text className="text-white font-semibold text-base">Open source repository</Text>
        </Pressable>
      </View>
    </>
  );
}
