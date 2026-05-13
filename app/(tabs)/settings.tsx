import { useEffect, useState } from 'react';
import { Alert, Platform, Pressable, Share, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ExportService } from '@/services/export/ExportService';
import { getDatabase } from '@/db/database';
import { useTargetsStore } from '@/stores/targetsStore';
import type { Target } from '@/types';
import {
  cancelDailyReminder,
  createAndroidNotificationChannel,
  getDailyReminderTime,
  requestNotificationPermissions,
  scheduleDailyReminder,
  type ReminderTime,
} from '@/services/notifications/NotificationService';

function localDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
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
  const [targetOverride, setTargetOverride] = useState<string | null>(null);
  const inputValue = targetOverride ?? currentTarget?.calories?.toString() ?? '';

  const [reminderEnabled, setReminderEnabled] = useState(false);
  const [reminderTime, setReminderTime] = useState<ReminderTime>({ hour: 20, minute: 0 });
  const [reminderHourInput, setReminderHourInput] = useState('20');
  const [reminderMinuteInput, setReminderMinuteInput] = useState('00');

  useEffect(() => {
    loadCurrentTarget(localDateStr());
    if (Platform.OS !== 'web') {
      createAndroidNotificationChannel();
      getDailyReminderTime().then((time) => {
        if (time) {
          setReminderEnabled(true);
          setReminderTime(time);
          setReminderHourInput(padTwo(time.hour));
          setReminderMinuteInput(padTwo(time.minute));
        }
      });
    }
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

  async function handleToggleReminder(enabled: boolean) {
    if (enabled) {
      const granted = await requestNotificationPermissions();
      if (!granted) {
        Alert.alert(
          'Permission required',
          'Enable notifications in system settings to use meal reminders.'
        );
        return;
      }
      await scheduleDailyReminder(reminderTime);
    } else {
      await cancelDailyReminder();
    }
    setReminderEnabled(enabled);
  }

  async function handleSaveReminderTime() {
    const hour = parseInt(reminderHourInput, 10);
    const minute = parseInt(reminderMinuteInput, 10);
    if (isNaN(hour) || hour < 0 || hour > 23 || isNaN(minute) || minute < 0 || minute > 59) {
      Alert.alert('Invalid time', 'Enter a valid hour (0–23) and minute (0–59).');
      return;
    }
    const time: ReminderTime = { hour, minute };
    setReminderTime(time);
    if (reminderEnabled) {
      await scheduleDailyReminder(time);
    }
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

        {/* Meal reminders — Android/iOS only */}
        {Platform.OS !== 'web' && (
          <View className="bg-white rounded-2xl px-4 py-4 mb-4 border border-gray-100">
            <View className="flex-row items-center justify-between mb-1">
              <Text className="text-base font-semibold text-gray-800">Daily meal reminder</Text>
              <Switch
                value={reminderEnabled}
                onValueChange={handleToggleReminder}
                trackColor={{ false: '#e5e7eb', true: '#10b981' }}
                thumbColor="#ffffff"
              />
            </View>
            <Text className="text-xs text-gray-400 mb-3">Get a daily nudge to log your meals.</Text>

            {reminderEnabled && (
              <View className="flex-row items-center mt-1">
                <Text className="text-sm text-gray-600 mr-3">Time</Text>
                <TextInput
                  className="bg-gray-100 rounded-xl px-3 py-2 text-gray-900 w-14 text-center"
                  value={reminderHourInput}
                  onChangeText={setReminderHourInput}
                  keyboardType="number-pad"
                  maxLength={2}
                  returnKeyType="next"
                />
                <Text className="text-gray-400 mx-1 text-lg font-bold">:</Text>
                <TextInput
                  className="bg-gray-100 rounded-xl px-3 py-2 text-gray-900 w-14 text-center"
                  value={reminderMinuteInput}
                  onChangeText={setReminderMinuteInput}
                  keyboardType="number-pad"
                  maxLength={2}
                  returnKeyType="done"
                  onSubmitEditing={handleSaveReminderTime}
                />
                <Pressable
                  onPress={handleSaveReminderTime}
                  className="bg-emerald-500 rounded-xl px-4 py-2 ml-3"
                >
                  <Text className="text-white font-semibold text-sm">Set</Text>
                </Pressable>
              </View>
            )}
          </View>
        )}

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
