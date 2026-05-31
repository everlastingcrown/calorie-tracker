import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform, useColorScheme, View } from 'react-native';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { createAndroidNotificationChannel } from '@/services/notifications/NotificationService';
import { usePreferencesStore } from '@/stores/preferencesStore';
import '../global.css';

// React Native Web: useLayoutEffect is a no-op during server rendering and
// produces a warning when called from library code. Patch it to useEffect in
// non-browser environments so SSR passes cleanly.
if (typeof document === 'undefined') {
  React.useLayoutEffect = React.useEffect;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const { preferences, loadPreferences } = usePreferencesStore();
  const isDark =
    preferences.theme === 'dark' || (preferences.theme === 'system' && colorScheme === 'dark');

  useEffect(() => {
    if (Platform.OS !== 'web') {
      createAndroidNotificationChannel();
    }
    loadPreferences();
  }, [loadPreferences]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      document.documentElement.dataset.theme = preferences.theme;
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    }
  }, [isDark, preferences.theme]);

  return (
    <ErrorBoundary>
      <View style={{ flex: 1, backgroundColor: isDark ? '#111827' : '#f9fafb' }}>
        <Stack screenOptions={{ headerShown: false }} />
        <StatusBar style={isDark ? 'light' : 'dark'} />
      </View>
    </ErrorBoundary>
  );
}
