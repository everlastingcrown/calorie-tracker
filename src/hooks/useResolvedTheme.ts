import React from 'react';
import { useColorScheme } from 'react-native';
import { usePreferencesStore } from '@/stores/preferencesStore';
import type { ThemePreference } from '@/stores/preferencesStore';

export type ResolvedTheme = 'light' | 'dark';

// NativeWind resets Android to system mode with the transient Appearance value
// "unspecified". Keep one shared concrete value so screens mounted during that
// reset resolve identically to screens that were already mounted.
let lastKnownSystemTheme: ResolvedTheme = 'light';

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

export function useResolvedTheme() {
  const colorScheme = useColorScheme();
  const preferences = usePreferencesStore((state) => state.preferences);
  React.useLayoutEffect(() => {
    if (preferences.theme === 'system' && (colorScheme === 'dark' || colorScheme === 'light')) {
      lastKnownSystemTheme = colorScheme;
    }
  }, [colorScheme, preferences.theme]);
  const resolvedTheme = resolveThemePreference(
    preferences.theme,
    colorScheme,
    lastKnownSystemTheme
  );
  const isDark = resolvedTheme === 'dark';

  return { isDark, themePreference: preferences.theme, resolvedTheme };
}
