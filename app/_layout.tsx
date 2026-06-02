import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colorScheme } from 'nativewind';
import { Platform, View } from 'react-native';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { startHealthAutoSync } from '@/services/health/HealthAutoSyncService';
import { createAndroidNotificationChannel } from '@/services/notifications/NotificationService';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { usePreferencesStore } from '@/stores/preferencesStore';
import '../global.css';

// React Native Web: useLayoutEffect is a no-op during server rendering and
// produces a warning when called from library code. Patch it to useEffect in
// non-browser environments so SSR passes cleanly.
if (typeof document === 'undefined') {
  React.useLayoutEffect = React.useEffect;
}

export default function RootLayout() {
  const { isDark, themePreference } = useResolvedTheme();
  const loadPreferences = usePreferencesStore((state) => state.loadPreferences);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      createAndroidNotificationChannel();
    }
    loadPreferences();
  }, [loadPreferences]);

  useEffect(() => startHealthAutoSync(), []);

  useEffect(() => {
    colorScheme.set(themePreference);
    if (Platform.OS === 'web') {
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.dataset.theme = themePreference;
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
      document.body.style.backgroundColor = isDark ? '#111827' : '#f9fafb';
    }
  }, [isDark, themePreference]);

  return (
    <ErrorBoundary>
      <View style={{ flex: 1, backgroundColor: isDark ? '#111827' : '#f9fafb' }}>
        <Stack screenOptions={{ headerShown: false }} />
        <StatusBar style={isDark ? 'light' : 'dark'} />
      </View>
    </ErrorBoundary>
  );
}
