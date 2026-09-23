import React from 'react';
import { Platform, useColorScheme } from 'react-native';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { ThemePreference } from '@/stores/preferencesStore';

export type ResolvedTheme = 'light' | 'dark';

// NativeWind resets Android to system mode with the transient Appearance value
// "unspecified". Keep one shared concrete value so screens mounted during that
// reset resolve identically to screens that were already mounted.
let lastKnownSystemTheme: ResolvedTheme = 'light';
let lastObservedThemePreference: ThemePreference | null = null;

function readWebSystemTheme(): ResolvedTheme {
  return typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

function subscribeToWebSystemTheme(onStoreChange: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => undefined;
  }

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  mediaQuery.addEventListener('change', onStoreChange);
  return () => mediaQuery.removeEventListener('change', onStoreChange);
}

const readLightTheme = (): ResolvedTheme => 'light';
const subscribeToDisabledWebSystemTheme = (): (() => void) => () => undefined;

function useWebSystemTheme(enabled: boolean): ResolvedTheme {
  return React.useSyncExternalStore(
    enabled ? subscribeToWebSystemTheme : subscribeToDisabledWebSystemTheme,
    enabled ? readWebSystemTheme : readLightTheme,
    readLightTheme
  );
}

export function resolveThemePreference(
  themePreference: ThemePreference,
  colorScheme: 'light' | 'dark' | 'unspecified' | null | undefined,
  systemFallback: ResolvedTheme = 'light'
): ResolvedTheme {
  if (themePreference === 'dark') return 'dark';
  if (themePreference === 'light') return 'light';
  if (colorScheme === 'dark' || colorScheme === 'light') return colorScheme;
  return systemFallback;
}

export function resolveSystemTheme(
  themePreference: ThemePreference,
  previousThemePreference: ThemePreference | null,
  colorScheme: 'light' | 'dark' | 'unspecified' | null | undefined,
  systemFallback: ResolvedTheme = 'light',
  appearanceIsIndependent = false
): ResolvedTheme {
  const isInitialAppearance = previousThemePreference === null;
  const isStableSystemPreference =
    themePreference === 'system' && previousThemePreference === 'system';

  // On native, NativeWind implements explicit themes through Appearance, so a
  // concrete value during an app-theme transition may be the override rather
  // than the OS setting. The web matchMedia source is independent of that override.
  if (
    (appearanceIsIndependent || isInitialAppearance || isStableSystemPreference) &&
    (colorScheme === 'dark' || colorScheme === 'light')
  ) {
    return colorScheme;
  }

  return systemFallback;
}

export function useResolvedThemeForPlatform(platformOS: string) {
  const colorScheme = useColorScheme();
  const webSystemTheme = useWebSystemTheme(platformOS === 'web');
  const preferences = usePreferencesStore((state) => state.preferences);
  const deviceColorScheme = platformOS === 'web' ? webSystemTheme : colorScheme;
  const systemTheme = resolveSystemTheme(
    preferences.theme,
    lastObservedThemePreference,
    deviceColorScheme,
    lastKnownSystemTheme,
    platformOS === 'web'
  );

  React.useLayoutEffect(() => {
    lastKnownSystemTheme = systemTheme;
    lastObservedThemePreference = preferences.theme;
  }, [preferences.theme, systemTheme]);

  const resolvedTheme = resolveThemePreference(
    preferences.theme,
    deviceColorScheme,
    lastKnownSystemTheme
  );
  const isDark = resolvedTheme === 'dark';

  return { isDark, themePreference: preferences.theme, resolvedTheme, systemTheme };
}

export function useResolvedTheme() {
  return useResolvedThemeForPlatform(Platform.OS);
}
