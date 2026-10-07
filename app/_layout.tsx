import { InAppBackupBanner } from '@/components/InAppBackupBanner';
import { claimDatasetUpdates, notifyDatasetApplied } from '@/stores/inAppNotificationStore';
import React, { useEffect } from 'react';
import { Redirect, Stack, router, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, AppState, Linking, Platform, View } from 'react-native';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FoodDatabaseUpdateBanner } from '@/components/FoodDatabaseUpdateBanner';
import { startHealthAutoSync } from '@/services/health/HealthAutoSyncService';
import { startGoogleDriveAutoSync } from '@/services/sync/GoogleDriveAutoSyncService';
import { startBurnBaselineRollover } from '@/services/burn/BurnBaselineRolloverService';
import {
  cleanupAbandonedBrandedFoodDatabaseDownloads,
  FoodDatabaseUpdateService,
  type FoodDatabaseUpdate,
} from '@/services/food-database';
import { createAndroidNotificationChannel } from '@/services/notifications/NotificationService';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { useThemePreferenceSync } from '@/hooks/useThemePreferenceSync';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { usePreferencesStore } from '@/stores/preferencesStore';
import { useFoodLongPressHintStore } from '@/stores/foodLongPressHintStore';
import { useDiaryStore } from '@/stores/diaryStore';
import { useBurnStore } from '@/stores/burnStore';
import { localDateString } from '@/utils/date';
import {
  parseWidgetDeepLink,
  resolveInitialWidgetDeepLink,
  widgetActionRoute,
  type WidgetDeepLinkResult,
} from '@/navigation/widgetDeepLink';
import { getInitialAndroidWidgetUrl } from '@/services/widget/CalorieWidget';
import '../global.css';

// React Native Web: useLayoutEffect is a no-op during server rendering and
// produces a warning when called from library code. Patch it to useEffect in
// non-browser environments so SSR passes cleanly.
if (typeof document === 'undefined') {
  React.useLayoutEffect = React.useEffect;
}

export default function RootLayout() {
  const recoverApp = React.useCallback(() => {
    const today = localDateString();
    useDiaryStore.getState().loadEntriesForDate(today);
    useBurnStore.getState().loadEntriesForDate(today);
    router.replace('/(tabs)');
  }, []);
  const { isDark, resolvedTheme, themePreference } = useResolvedTheme();
  useThemePreferenceSync(themePreference);
  const pathname = usePathname();
  const datasetUpdateStrategy = usePreferencesStore(
    (state) => state.preferences.datasetUpdateStrategy
  );
  const notificationsEnabled = usePreferencesStore(
    (state) => state.preferences.inAppNotificationsEnabled
  );
  const loadPreferences = usePreferencesStore((state) => state.loadPreferences);
  const loadFoodLongPressHintStatus = useFoodLongPressHintStore(
    (state) => state.loadDismissedStatus
  );
  const {
    completed: onboardingCompleted,
    disclaimerAccepted,
    hydrated: onboardingHydrated,
    loadOnboardingStatus,
  } = useOnboardingStore();
  const [foodDatabaseUpdates, setFoodDatabaseUpdates] = React.useState<FoodDatabaseUpdate[]>([]);
  const [initialWidgetLink, setInitialWidgetLink] = React.useState<
    WidgetDeepLinkResult | 'pending'
  >('pending');
  const widgetNavigationReady = React.useRef(false);
  const widgetUrlEventQueued = React.useRef(false);
  const onboardingReady = onboardingHydrated && onboardingCompleted && disclaimerAccepted;
  const foodDatabaseUpdateService = React.useMemo(
    () =>
      new FoodDatabaseUpdateService(undefined, undefined, undefined, undefined, (update) => {
        notifyDatasetApplied(update.databaseId, update.countryName, update.availableVersion);
      }),
    []
  );

  const handleWidgetLink = React.useCallback((result: WidgetDeepLinkResult) => {
    if (result.kind === 'action') {
      router.replace(widgetActionRoute(result.action));
    } else if (result.kind === 'unrecognized') {
      console.warn(`Ignoring unrecognized widget action: ${result.target}`);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const nativeActivityUrl = getInitialAndroidWidgetUrl();

    const subscription = Linking.addEventListener('url', ({ url }) => {
      const result = parseWidgetDeepLink(url);
      if (result.kind === 'none') return;
      widgetUrlEventQueued.current = true;

      if (widgetNavigationReady.current) {
        handleWidgetLink(result);
      } else {
        setInitialWidgetLink(result);
      }
    });

    void Linking.getInitialURL()
      .then((url) => {
        if (active && !widgetNavigationReady.current && !widgetUrlEventQueued.current) {
          setInitialWidgetLink(resolveInitialWidgetDeepLink(url, nativeActivityUrl));
        }
      })
      .catch(() => {
        if (active && !widgetNavigationReady.current && !widgetUrlEventQueued.current) {
          setInitialWidgetLink(parseWidgetDeepLink(nativeActivityUrl));
        }
      });

    return () => {
      active = false;
      subscription.remove();
    };
  }, [handleWidgetLink]);

  useEffect(() => {
    if (!onboardingReady || widgetNavigationReady.current || initialWidgetLink === 'pending') {
      return;
    }

    widgetNavigationReady.current = true;
    handleWidgetLink(initialWidgetLink);
  }, [handleWidgetLink, initialWidgetLink, onboardingReady]);

  useEffect(() => {
    if (Platform.OS !== 'web') {
      createAndroidNotificationChannel();
      void cleanupAbandonedBrandedFoodDatabaseDownloads();
    }
    loadPreferences();
    void loadFoodLongPressHintStatus();
    loadOnboardingStatus();
  }, [loadFoodLongPressHintStatus, loadOnboardingStatus, loadPreferences]);

  useEffect(() => {
    if (onboardingReady && initialWidgetLink !== 'pending') return startHealthAutoSync();
    return undefined;
  }, [onboardingReady, initialWidgetLink]);

  useEffect(() => {
    if (Platform.OS === 'android') return startGoogleDriveAutoSync();
    return undefined;
  }, []);

  useEffect(() => startBurnBaselineRollover(), []);

  useEffect(() => {
    if (!onboardingCompleted || !disclaimerAccepted) return;
    const check = (bypassDebounce = false) => {
      void foodDatabaseUpdateService
        .check(usePreferencesStore.getState().preferences.datasetUpdateStrategy, { bypassDebounce })
        .then((result) => {
          if (!result.skipped) {
            const updates = claimDatasetUpdates(result.updates);
            setFoodDatabaseUpdates(updates);
          }
        })
        .catch(() => undefined);
    };
    check();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    const unsubscribe = usePreferencesStore.subscribe((state, previous) => {
      if (state.preferences.datasetUpdateStrategy !== previous.preferences.datasetUpdateStrategy) {
        check(true);
      }
    });
    return () => {
      subscription.remove();
      unsubscribe();
    };
  }, [disclaimerAccepted, foodDatabaseUpdateService, onboardingCompleted]);

  useEffect(
    () =>
      usePreferencesStore.subscribe((state) => {
        if (!state.preferences.inAppNotificationsEnabled) setFoodDatabaseUpdates([]);
      }),
    []
  );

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
      <ErrorBoundary restartApp={recoverApp}>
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

  if (initialWidgetLink === 'pending') {
    return (
      <ErrorBoundary restartApp={recoverApp}>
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

  return (
    <ErrorBoundary restartApp={recoverApp}>
      <View style={{ flex: 1, backgroundColor }}>
        <FoodDatabaseUpdateBanner
          updates={
            notificationsEnabled && datasetUpdateStrategy === 'notify' ? foodDatabaseUpdates : []
          }
          isDark={isDark}
          onOpen={() => {
            const updates = foodDatabaseUpdates.map((update) => update.databaseId).join(',');
            setFoodDatabaseUpdates([]);
            router.push({ pathname: '/settings/data-sources', params: { updates } });
          }}
          onRemindLater={() => {
            setFoodDatabaseUpdates([]);
            void foodDatabaseUpdateService.remindLater();
          }}
          onDismiss={() => {
            const updates = foodDatabaseUpdates;
            setFoodDatabaseUpdates([]);
            void foodDatabaseUpdateService.dismiss(updates);
          }}
        />
        <Stack screenOptions={{ headerShown: false }} />
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <InAppBackupBanner isDark={isDark} />
      </View>
    </ErrorBoundary>
  );
}
