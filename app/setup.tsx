import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useTargetsStore } from '@/stores/targetsStore';
import type { Target } from '@/types';

function localDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function SetupScreen() {
  const { isDark } = useResolvedTheme();
  const completeOnboarding = useOnboardingStore((state) => state.completeOnboarding);
  const saveTarget = useTargetsStore((state) => state.saveTarget);
  const countryCode = usePreferencesStore((state) => state.preferences.countryCode);
  const [targetInput, setTargetInput] = useState('2000');
  const [saving, setSaving] = useState(false);

  const backgroundColor = isDark ? '#111827' : '#f9fafb';
  const cardStyle = {
    backgroundColor: isDark ? '#1f2937' : '#ffffff',
    borderColor: isDark ? '#374151' : '#e5e7eb',
  };
  const titleColor = isDark ? '#f9fafb' : '#111827';
  const labelColor = isDark ? '#d1d5db' : '#4b5563';
  const mutedColor = isDark ? '#9ca3af' : '#6b7280';

  async function finishSetup() {
    const calories = parseInt(targetInput, 10);
    if (!Number.isFinite(calories) || calories <= 0) {
      Alert.alert('Invalid value', 'Enter a daily calorie target greater than 0.');
      return;
    }

    setSaving(true);
    try {
      const target: Target = {
        id: generateId(),
        calories,
        proteinG: null,
        carbsG: null,
        fatG: null,
        effectiveFrom: localDateStr(),
      };
      saveTarget(target);
      await completeOnboarding();
      router.replace('/(tabs)');
    } catch {
      Alert.alert('Setup not saved', 'Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <SafeAreaView
      className="flex-1"
      style={{ backgroundColor }}
      accessibilityLabel="First run onboarding"
    >
      <ScrollView className="flex-1" contentContainerClassName="px-6 pt-8 pb-10">
        <Text className="text-xs font-semibold text-emerald-600 uppercase">Welcome</Text>
        <Text className="text-4xl font-bold mt-2" style={{ color: titleColor }}>
          Calorie Tracker
        </Text>
        <Text className="text-base mt-3" style={{ color: mutedColor }}>
          Set the basics once, then start logging meals without an account or network dependency.
        </Text>

        <View className="mt-7 rounded-lg border px-4 py-4" style={cardStyle}>
          <Text className="text-xs font-semibold text-emerald-600 uppercase">Step 1</Text>
          <Text className="text-xl font-bold mt-1" style={{ color: titleColor }}>
            Choose your daily target
          </Text>
          <Text className="text-sm mt-2" style={{ color: labelColor }}>
            This becomes the calorie goal shown in your diary. You can change it later in Settings.
          </Text>
          <TextInput
            value={targetInput}
            onChangeText={setTargetInput}
            keyboardType="numeric"
            className="mt-4 rounded-lg border px-4 py-3 text-lg"
            style={{
              color: titleColor,
              borderColor: cardStyle.borderColor,
              backgroundColor: isDark ? '#111827' : '#f9fafb',
            }}
            accessibilityLabel="Onboarding daily calorie target input"
          />
        </View>

        <View className="mt-4 rounded-lg border px-4 py-4" style={cardStyle}>
          <Text className="text-xs font-semibold text-emerald-600 uppercase">Step 2</Text>
          <Text className="text-xl font-bold mt-1" style={{ color: titleColor }}>
            Add branded foods when you need them
          </Text>
          <Text className="text-sm mt-2" style={{ color: labelColor }}>
            The bundled foods work offline. Optional branded databases can be downloaded later from
            Data Sources for faster packaged-food lookup
            {countryCode ? `, including suggestions for ${countryCode}` : ''}.
          </Text>
        </View>

        <View className="mt-4 rounded-lg border px-4 py-4" style={cardStyle}>
          <Text className="text-xs font-semibold text-emerald-600 uppercase">Step 3</Text>
          <Text className="text-xl font-bold mt-1" style={{ color: titleColor }}>
            Start with your diary
          </Text>
          <Text className="text-sm mt-2" style={{ color: labelColor }}>
            Meals are grouped into Breakfast, Lunch, Dinner, and Snacks so logging stays fast.
          </Text>
        </View>

        <Pressable
          onPress={() => void finishSetup()}
          disabled={saving}
          className="mt-7 rounded-lg px-4 py-4 items-center"
          style={{ backgroundColor: saving ? '#9ca3af' : '#059669' }}
          accessibilityRole="button"
          accessibilityLabel="Finish onboarding"
        >
          <Text className="text-white font-semibold text-base">
            {saving ? 'Saving...' : 'Start tracking'}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
