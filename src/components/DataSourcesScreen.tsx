import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { FoodSourceAttribution } from '@/data/foodAttribution';
import { foodSourceAttributions } from '@/data/foodAttribution';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';

interface DataSourcesScreenProps {
  attributions?: FoodSourceAttribution[];
  onBack?: () => void;
}

export function DataSourcesScreen({
  attributions = foodSourceAttributions,
  onBack,
}: DataSourcesScreenProps) {
  const { isDark } = useResolvedTheme();
  const backgroundColor = isDark ? '#111827' : '#f9fafb';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#f3f4f6',
  };
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const labelColor = isDark ? '#d1d5db' : '#4b5563';
  const mutedColor = '#9ca3af';

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor }} testID="data-sources-screen">
      <ScrollView className="flex-1" contentContainerClassName="px-6 pt-6 pb-8">
        <View className="flex-row items-center mb-5">
          {onBack && (
            <Pressable
              onPress={onBack}
              className="rounded-xl px-3 py-2 mr-3 border"
              style={{
                borderColor: cardStyle.borderColor,
                backgroundColor: cardStyle.backgroundColor,
              }}
              accessibilityRole="button"
              accessibilityLabel="Back to settings"
            >
              <Text className="font-semibold" style={{ color: titleColor }}>
                Back
              </Text>
            </Pressable>
          )}
          <Text className="text-2xl font-bold flex-1" style={{ color: titleColor }}>
            Data Sources
          </Text>
        </View>

        <Text className="text-sm mb-4" style={{ color: labelColor }}>
          Food search and bundled foods use these source databases and licenses.
        </Text>

        {attributions.map((source) => (
          <View key={source.id} className="rounded-2xl px-4 py-4 mb-4 border" style={cardStyle}>
            <View className="flex-row items-start justify-between mb-2">
              <Text className="text-base font-semibold flex-1 pr-3" style={{ color: titleColor }}>
                {source.name}
              </Text>
              <Text className="text-xs font-semibold" style={{ color: mutedColor }}>
                {source.licenseType}
              </Text>
            </View>
            <Text className="text-xs mb-3" style={{ color: mutedColor }}>
              {source.foodCountLabel}
            </Text>
            <Text className="text-sm mb-3" style={{ color: labelColor }}>
              {source.attribution}
            </Text>
            <View className="flex-row flex-wrap">
              <Pressable
                onPress={() => Linking.openURL(source.originalSourceUrl)}
                className="rounded-xl px-3 py-2 mr-2 mb-2 border"
                style={{ borderColor: '#10b981' }}
                accessibilityRole="link"
                accessibilityLabel={source.sourceLinkLabel}
              >
                <Text className="text-sm font-semibold" style={{ color: '#059669' }}>
                  Original source
                </Text>
              </Pressable>
              <Pressable
                onPress={() => Linking.openURL(source.derivedDatabaseUrl)}
                className="rounded-xl px-3 py-2 mb-2 border"
                style={{ borderColor: cardStyle.borderColor }}
                accessibilityRole="link"
                accessibilityLabel={source.derivedLinkLabel}
              >
                <Text className="text-sm font-semibold" style={{ color: labelColor }}>
                  Derived database
                </Text>
              </Pressable>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}
