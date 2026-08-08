import React, { useEffect } from 'react';
import { Redirect, Stack, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Platform, View } from 'react-native';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { startHealthAutoSync } from '@/services/health/HealthAutoSyncService';
import { synchronizeFoodSeedVersion } from '@/services/food-seed/FoodSeedVersionSync';
import { cleanupAbandonedBrandedFoodDatabaseDownloads } from '@/services/food-database';
import { createAndroidNotificationChannel } from '@/services/notifications/NotificationService';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useThemePreferenceSync } from '@/hooks/useThemePreferenceSync';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import '../global.css';

// React Native Web: useLayoutEffect is a no-op during server rendering and
// produces a warning when called from library code. Patch it to useEffect in
// non-browser environments so SSR passes cleanly.
if (typeof document === 'undefined') {
  React.useLayoutEffect = React.useEffect;
}

export default function RootLayout() {
  const { isDark, resolvedTheme, themePreference } = useResolvedTheme();
  useThemePreferenceSync(themePreference);
  const pathname = usePathname();
  const loadPreferences = usePreferencesStore((state) => state.loadPreferences);
  const {
    completed: onboardingCompleted,
    disclaimerAccepted,
    hydrated: onboardingHydrated,
    loadOnboardingStatus,
  } = useOnboardingStore();

  useEffect(() => {
    if (Platform.OS !== 'web') {
      createAndroidNotificationChannel();
      void cleanupAbandonedBrandedFoodDatabaseDownloads();
    }
    loadPreferences();
    loadOnboardingStatus();
    void synchronizeFoodSeedVersion().catch(() => {
      // The bundled seed remains the known-good offline fallback. Settings exposes retry/errors.
    });
  }, [loadOnboardingStatus, loadPreferences]);

  useEffect(() => startHealthAutoSync(), []);

  React.useLayoutEffect(() => {
    if (Platform.OS === 'web') {
      document.documentElement.classList.toggle('dark', isDark);
      document.documentElement.dataset.theme = resolvedTheme;
      document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
      document.body.style.backgroundColor = isDark ? '#111827' : '#f9fafb';
    }
  }, [isDark, resolvedTheme, themePreference]);

  const setupPath = pathname === '/setup';
  const disclaimerPath = pathname === '/health-disclaimer';
  const backgroundColor = isDark ? '#111827' : '#f9fafb';

  if (!onboardingHydrated) {
    return (
      <ErrorBoundary>
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor,
          }}
        >
          <ActivityIndicator size="small" color="#10b981" />
          <StatusBar style={isDark ? 'light' : 'dark'} />
        </View>
      </ErrorBoundary>
    );
  }

  if (!onboardingCompleted && !setupPath) {
    return <Redirect href="/setup" />;
  }

  if (onboardingCompleted && !disclaimerAccepted && !disclaimerPath) {
    return <Redirect href="/health-disclaimer" />;
  }

  if (onboardingCompleted && disclaimerAccepted && (setupPath || disclaimerPath)) {
    return <Redirect href="/(tabs)" />;
  }

  return (
    <ErrorBoundary>
      <View style={{ flex: 1, backgroundColor }}>
        <Stack screenOptions={{ headerShown: false }} />
        <StatusBar style={isDark ? 'light' : 'dark'} />
      </View>
    </ErrorBoundary>
  );
}
