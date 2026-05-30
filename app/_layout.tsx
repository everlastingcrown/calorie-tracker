import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Platform } from 'react-native';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { createAndroidNotificationChannel } from '@/services/notifications/NotificationService';
import '../global.css';

// React Native Web: useLayoutEffect is a no-op during server rendering and
// produces a warning when called from library code. Patch it to useEffect in
// non-browser environments so SSR passes cleanly.
if (typeof document === 'undefined') {
  React.useLayoutEffect = React.useEffect;
}

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS !== 'web') {
      createAndroidNotificationChannel();
    }
  }, []);

  return (
    <ErrorBoundary>
      <Stack screenOptions={{ headerShown: false }} />
      <StatusBar style="auto" />
    </ErrorBoundary>
  );
}
