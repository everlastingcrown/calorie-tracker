import { Platform, Pressable, Text, View } from 'react-native';
import { formatExportDate } from './settingsUtils';
import type { SettingsSectionStyles } from './settingsStyles';

interface DataPrivacySectionProps extends Pick<
  SettingsSectionStyles,
  'cardStyle' | 'cardTitleStyle' | 'sectionTitleStyle'
> {
  importing: boolean;
  lastExportedAt: string | null;
  onClearDiaryData: () => void;
  onDiaryExport: () => void;
  onExport: () => void;
  onImport: () => void;
}

export function DataPrivacySection({
  cardStyle,
  cardTitleStyle,
  importing,
  lastExportedAt,
  onClearDiaryData,
  onDiaryExport,
  onExport,
  onImport,
  sectionTitleStyle,
}: DataPrivacySectionProps) {
  return (
    <>
      <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
        Sync &amp; backup
      </Text>
      {Platform.OS !== 'web' ? (
        <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
          <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
            File backup
          </Text>
          <Text className="text-xs text-gray-400 mb-2">
            Export a portable JSON file to save or share manually. Importing restores the same data
            as cloud sync.
          </Text>
          {lastExportedAt ? (
            <Text className="text-xs text-gray-400 mb-3">
              Last backup: {formatExportDate(lastExportedAt)}
            </Text>
          ) : (
            <Text className="text-xs text-gray-400 mb-3">No backup yet.</Text>
          )}
          <Pressable
            onPress={onExport}
            className="bg-blue-600 rounded-xl py-3 px-5 items-center mb-3"
          >
            <Text className="text-white font-semibold text-base">Export data as JSON</Text>
          </Pressable>
          <Pressable
            onPress={onImport}
            disabled={importing}
            className="bg-gray-700 rounded-xl py-3 px-5 items-center"
          >
            <Text className="text-white font-semibold text-base">
              {importing ? 'Importing…' : 'Import from JSON backup'}
            </Text>
          </Pressable>
        </View>
      ) : (
        <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
          <Text className="text-base font-semibold mb-3" style={cardTitleStyle}>
            File backup
          </Text>
          <Text className="text-xs text-gray-400 mb-3">
            Portable JSON file import and export are available on Android and iOS.
          </Text>
          <Pressable onPress={onExport} className="bg-blue-600 rounded-xl py-3 px-5 items-center">
            <Text className="text-white font-semibold text-base">Export data as JSON</Text>
          </Pressable>
        </View>
      )}

      <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
        <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
          Diary data
        </Text>
        <Text className="text-xs text-gray-400 mb-3">
          Export logged foods to a CSV for spreadsheets, or delete diary entries while keeping
          foods, targets, and preferences.
        </Text>
        <Pressable
          onPress={onDiaryExport}
          className="bg-emerald-600 rounded-xl py-3 px-5 items-center mb-3"
          accessibilityRole="button"
          accessibilityLabel="Open food diary CSV export"
        >
          <Text className="text-white font-semibold text-base">Export food diary as CSV</Text>
        </Pressable>
        <Pressable
          onPress={onClearDiaryData}
          className="bg-red-600 rounded-xl py-3 px-5 items-center"
          accessibilityRole="button"
          accessibilityLabel="Clear all diary data"
        >
          <Text className="text-white font-semibold text-base">Clear all diary data</Text>
        </Pressable>
      </View>
    </>
  );
}
