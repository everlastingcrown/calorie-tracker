import type { ReactNode } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { formatExportDate } from './settingsUtils';
import type { SettingsSectionStyles } from './settingsStyles';

interface FileBackupSectionProps extends Pick<
  SettingsSectionStyles,
  'cardStyle' | 'cardTitleStyle'
> {
  importing: boolean;
  lastExportedAt: string | null;
  onExport: () => void;
  onImport: () => void;
}

interface DiaryDataSectionProps extends Pick<
  SettingsSectionStyles,
  'cardStyle' | 'cardTitleStyle' | 'sectionTitleStyle'
> {
  onClearDiaryData: () => void;
}

interface SyncBackupSectionProps extends Pick<SettingsSectionStyles, 'sectionTitleStyle'> {
  children: ReactNode;
}

export function SyncBackupSection({ children, sectionTitleStyle }: SyncBackupSectionProps) {
  return (
    <View testID="settings-backup-section">
      <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
        Sync &amp; backup
      </Text>
      {children}
    </View>
  );
}

export function FileBackupSection({
  cardStyle,
  cardTitleStyle,
  importing,
  lastExportedAt,
  onExport,
  onImport,
}: FileBackupSectionProps) {
  return (
    <>
      {Platform.OS !== 'web' ? (
        <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
          <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
            File backup
          </Text>
          <Text className="text-xs text-gray-400 mb-2">
            Keep a portable JSON copy yourself. It contains the same app data as cloud backup.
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
            accessibilityRole="button"
            accessibilityLabel="Export data as JSON"
          >
            <Text className="text-white font-semibold text-base">Export data as JSON</Text>
          </Pressable>
          <Pressable
            onPress={onImport}
            disabled={importing}
            className="bg-gray-700 rounded-xl py-3 px-5 items-center"
            accessibilityRole="button"
            accessibilityLabel="Import from JSON backup"
            accessibilityState={{ disabled: importing }}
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
    </>
  );
}

export function DiaryDataSection({
  cardStyle,
  cardTitleStyle,
  onClearDiaryData,
  sectionTitleStyle,
}: DiaryDataSectionProps) {
  return (
    <>
      <Text className="text-xs font-semibold uppercase mt-2 mb-2" style={sectionTitleStyle}>
        Delete data
      </Text>
      <View className="rounded-2xl px-4 py-4 border mb-4" style={cardStyle}>
        <Text className="text-base font-semibold mb-1" style={cardTitleStyle}>
          Diary data
        </Text>
        <Text className="text-xs text-gray-400 mb-3">
          CSV export is available from History. Delete diary entries here while keeping foods,
          targets, and preferences.
        </Text>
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
