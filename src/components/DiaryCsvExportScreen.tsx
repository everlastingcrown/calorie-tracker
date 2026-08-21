import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { buildDiaryCsv } from '@/services/export/DiaryCsvExportService';
import { useDiaryStore } from '@/stores/diaryStore';
import { useFoodStore } from '@/stores/foodStore';
import { dateOffset, isValidLocalDateString, localDateString } from '@/utils/date';

type ExportScope = 'all' | 'range';

function downloadWebCsv(csv: string, filename: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

interface DiaryCsvExportScreenProps {
  onBack?: () => void;
}

export function DiaryCsvExportScreen({ onBack }: DiaryCsvExportScreenProps) {
  const { isDark } = useResolvedTheme();
  const today = localDateString();
  const [scope, setScope] = useState<ExportScope>('all');
  const [startDate, setStartDate] = useState(dateOffset(today, -29));
  const [endDate, setEndDate] = useState(today);
  const getEntriesByDateRange = useDiaryStore((state) => state.getEntriesByDateRange);
  const getFoodsByIds = useFoodStore((state) => state.getFoodsByIds);
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#e5e7eb',
  };

  const exportCsv = useCallback(async () => {
    if (
      scope === 'range' &&
      (!isValidLocalDateString(startDate) ||
        !isValidLocalDateString(endDate) ||
        startDate > endDate)
    ) {
      Alert.alert(
        'Check date range',
        'Enter valid dates in YYYY-MM-DD format, with start before end.'
      );
      return;
    }

    const exportStart = scope === 'all' ? '0000-01-01' : startDate;
    const exportEnd = scope === 'all' ? '9999-12-31' : endDate;
    const entries = getEntriesByDateRange(exportStart, exportEnd);
    const foods = getFoodsByIds([...new Set(entries.map((entry) => entry.foodId))]);
    const csv = buildDiaryCsv(entries, foods);
    const filename =
      scope === 'all'
        ? `calorie-diary-all-${today}.csv`
        : `calorie-diary-${startDate}-to-${endDate}.csv`;

    if (Platform.OS === 'web') {
      downloadWebCsv(csv, filename);
      return;
    }

    const exportFile = new File(Paths.cache, filename);
    try {
      exportFile.write(csv);
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Export failed', 'File sharing is not available on this device.');
        return;
      }
      await Sharing.shareAsync(exportFile.uri, {
        mimeType: 'text/csv',
        dialogTitle: 'Export food diary',
        UTI: 'public.comma-separated-values-text',
      });
    } catch {
      Alert.alert('Export failed', 'Unable to export diary data. Please try again.');
    } finally {
      try {
        exportFile.delete();
      } catch {
        // best-effort cleanup
      }
    }
  }, [endDate, getEntriesByDateRange, getFoodsByIds, scope, startDate, today]);

  return (
    <SafeAreaView className="flex-1 bg-gray-50 dark:bg-gray-900" testID="diary-csv-export-screen">
      <ScrollView className="flex-1" contentContainerClassName="px-6 pt-6 pb-8">
        <View className="mb-5 flex-row items-center">
          {onBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to settings"
              className="mr-3 rounded-xl border px-3 py-2"
              style={cardStyle}
              onPress={onBack}
            >
              <Text className="font-semibold text-gray-700 dark:text-gray-200">Back</Text>
            </Pressable>
          ) : null}
          <View className="flex-1">
            <Text className="text-2xl font-bold text-gray-900 dark:text-gray-50">
              Export food diary
            </Text>
            <Text className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Download one row per logged food. Quantities are in grams.
            </Text>
          </View>
        </View>

        <View className="mb-4 rounded-2xl border p-4" style={cardStyle}>
          <Text className="mb-3 text-base font-semibold text-gray-900 dark:text-gray-50">
            Data to export
          </Text>
          <View className="flex-row rounded-xl border border-gray-200 bg-gray-100 p-1 dark:border-gray-600 dark:bg-gray-700">
            {(
              [
                ['all', 'All data'],
                ['range', 'Date range'],
              ] as const
            ).map(([value, label]) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: scope === value }}
                className={`flex-1 rounded-lg px-3 py-3 ${scope === value ? 'bg-emerald-600' : ''}`}
                onPress={() => setScope(value)}
              >
                <Text
                  className={`text-center font-semibold ${scope === value ? 'text-white' : 'text-gray-700 dark:text-gray-200'}`}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </View>

          {scope === 'range' ? (
            <View className="mt-4 gap-4">
              <View>
                <Text className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                  Start date
                </Text>
                <TextInput
                  accessibilityLabel="CSV export start date"
                  autoCapitalize="none"
                  className="rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-50"
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={isDark ? '#6b7280' : '#9ca3af'}
                  value={startDate}
                  onChangeText={setStartDate}
                />
              </View>
              <View>
                <Text className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                  End date
                </Text>
                <TextInput
                  accessibilityLabel="CSV export end date"
                  autoCapitalize="none"
                  className="rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-50"
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={isDark ? '#6b7280' : '#9ca3af'}
                  value={endDate}
                  onChangeText={setEndDate}
                />
              </View>
            </View>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Download food diary CSV"
          className="rounded-xl bg-emerald-600 px-5 py-4"
          onPress={exportCsv}
        >
          <Text className="text-center text-base font-semibold text-white">Export CSV</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
