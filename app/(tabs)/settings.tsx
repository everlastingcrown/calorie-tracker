import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, Share, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExportService } from '@/services/export/ExportService';
import { getDatabase } from '@/db/database';
import { useTargetsStore } from '@/stores/targetsStore';
import type { Target } from '@/types';

function localDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

async function handleExport() {
  if (Platform.OS === 'web') {
    Alert.alert('Not supported', 'Data export is not available on web.');
    return;
  }
  try {
    const json = new ExportService(getDatabase()).exportAsJson();
    await Share.share({ message: json, title: 'calorie-tracker-backup.json' });
  } catch {
    Alert.alert('Export failed', 'Unable to export data. Please try again.');
  }
}

export default function SettingsScreen() {
  const { currentTarget, loadCurrentTarget, saveTarget } = useTargetsStore();
  // null = user hasn't typed yet; fall back to saved value
  const [targetOverride, setTargetOverride] = useState<string | null>(null);
  const inputValue = targetOverride ?? currentTarget?.calories?.toString() ?? '';

  useEffect(() => {
    loadCurrentTarget(localDateStr());
  }, [loadCurrentTarget]);

  function handleSaveTarget() {
    const calories = parseInt(inputValue, 10);
    if (isNaN(calories) || calories <= 0) {
      Alert.alert('Invalid value', 'Please enter a valid calorie target greater than 0.');
      return;
    }
    const target: Target = {
      id: generateId(),
      calories,
      proteinG: null,
      carbsG: null,
      fatG: null,
      effectiveFrom: localDateStr(),
    };
    saveTarget(target);
    setTargetOverride(null);
  }

  return (
    <SafeAreaView className="flex-1 bg-gray-50">
      <View className="px-6 pt-6">
        <Text className="text-2xl font-bold text-gray-900 mb-6">Settings</Text>

        {/* Daily calorie target */}
        <View className="bg-white rounded-2xl px-4 py-4 mb-4 border border-gray-100">
          <Text className="text-base font-semibold text-gray-800 mb-1">Daily calorie target</Text>
          <Text className="text-xs text-gray-400 mb-3">
            Used to show your progress toward your goal on the home screen.
          </Text>
          <View className="flex-row items-center">
            <TextInput
              className="flex-1 bg-gray-100 rounded-xl px-4 py-3 text-gray-900 mr-3"
              placeholder="e.g. 2000"
              placeholderTextColor="#9ca3af"
              value={inputValue}
              onChangeText={setTargetOverride}
              keyboardType="numeric"
              returnKeyType="done"
              onSubmitEditing={handleSaveTarget}
            />
            <Pressable onPress={handleSaveTarget} className="bg-emerald-500 rounded-xl px-5 py-3">
              <Text className="text-white font-semibold">Save</Text>
            </Pressable>
          </View>
          {currentTarget !== null && (
            <Text className="text-xs text-gray-400 mt-2">
              Current goal: {currentTarget.calories} kcal/day
            </Text>
          )}
        </View>

        {/* Export */}
        <View className="bg-white rounded-2xl px-4 py-4 border border-gray-100">
          <Text className="text-base font-semibold text-gray-800 mb-3">Data</Text>
          <Pressable
            onPress={handleExport}
            className="bg-blue-600 rounded-xl py-3 px-5 items-center"
          >
            <Text className="text-white font-semibold text-base">Export data as JSON</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}
